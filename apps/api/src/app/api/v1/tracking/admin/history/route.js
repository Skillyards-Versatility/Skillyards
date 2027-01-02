import { and, asc, eq, gte, lte } from "drizzle-orm";
import {
  db,
  employeeLocationHistory,
  employeeTrackingSessions,
  employeeVisits,
  institutions,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingAdmin,
  computeRouteDistanceKm,
} from "@/modules/tracking/tracking.schema";
import {
  computeVisitGeofence,
  detectRouteStops,
} from "@/modules/tracking/tracking.analytics";
import { reverseGeocodeBatch } from "@/modules/tracking/tracking.geocode";
import {
  getCachedAdminJson,
  setCachedAdminJson,
} from "@/modules/tracking/tracking.redis";

async function getHandler(req) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get("sessionId");
  const employeeId = searchParams.get("employeeId");
  const date = searchParams.get("date");

  if (sessionId) {
    const cached = await getCachedAdminJson(`field_sales:admin:route:${sessionId}`);
    if (cached) {
      return apiSuccess("Route history fetched", cached);
    }
  }

  const conditions = [];
  const visitConditions = [];
  if (sessionId) {
    conditions.push(eq(employeeLocationHistory.sessionId, sessionId));
    visitConditions.push(eq(employeeVisits.sessionId, sessionId));
  } else if (employeeId && date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const start = new Date(`${date}T00:00:00.000+05:30`);
    const end = new Date(`${date}T23:59:59.999+05:30`);
    conditions.push(eq(employeeLocationHistory.employeeId, employeeId));
    conditions.push(gte(employeeLocationHistory.capturedAt, start));
    conditions.push(lte(employeeLocationHistory.capturedAt, end));
    visitConditions.push(eq(employeeVisits.employeeId, employeeId));
    visitConditions.push(gte(employeeVisits.checkInAt, start));
    visitConditions.push(lte(employeeVisits.checkInAt, end));
  } else {
    return apiError(
      "Provide sessionId OR (employeeId and date=YYYY-MM-DD)",
      "VALIDATION_ERROR",
      400,
    );
  }

  const [points, rawVisits] = await Promise.all([
    db
      .select({
        id: employeeLocationHistory.id,
        latitude: employeeLocationHistory.latitude,
        longitude: employeeLocationHistory.longitude,
        accuracy: employeeLocationHistory.accuracy,
        speed: employeeLocationHistory.speed,
        heading: employeeLocationHistory.heading,
        capturedAt: employeeLocationHistory.capturedAt,
      })
      .from(employeeLocationHistory)
      .where(and(...conditions))
      .orderBy(asc(employeeLocationHistory.capturedAt))
      .limit(2000),
    db
      .select({
        id: employeeVisits.id,
        institutionId: employeeVisits.institutionId,
        institutionName: institutions.name,
        institutionAddress: institutions.address,
        institutionLatitude: institutions.latitude,
        institutionLongitude: institutions.longitude,
        checkInAt: employeeVisits.checkInAt,
        checkOutAt: employeeVisits.checkOutAt,
        checkInLatitude: employeeVisits.checkInLatitude,
        checkInLongitude: employeeVisits.checkInLongitude,
        status: employeeVisits.status,
      })
      .from(employeeVisits)
      .leftJoin(institutions, eq(employeeVisits.institutionId, institutions.id))
      .where(and(...visitConditions))
      .orderBy(asc(employeeVisits.checkInAt)),
  ]);

  const { stops, idleMinutes, movingMinutes } = detectRouteStops(points);
  const geo = await reverseGeocodeBatch(stops, 5);
  const enrichedStops = stops.map((s) => ({
    ...s,
    placeName: geo.getPlace(s.latitude, s.longitude),
  }));

  const visits = rawVisits.map((v) => ({
    ...v,
    ...computeVisitGeofence(v),
  }));

  const payload = {
    points,
    pointCount: points.length,
    distanceKm: computeRouteDistanceKm(points),
    stops: enrichedStops,
    idleMinutes,
    movingMinutes,
    visits,
  };

  if (sessionId) {
    const [sess] = await db
      .select({ status: employeeTrackingSessions.status })
      .from(employeeTrackingSessions)
      .where(eq(employeeTrackingSessions.id, sessionId))
      .limit(1);
    if (sess?.status === "COMPLETED") {
      await setCachedAdminJson(`field_sales:admin:route:${sessionId}`, payload, 600);
    }
  }

  return apiSuccess("Route history fetched", payload);
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});
