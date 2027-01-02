import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, employeeVisits, institutions, users } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import { canAccessTrackingAdmin } from "@/modules/tracking/tracking.schema";
import { computeVisitGeofence } from "@/modules/tracking/tracking.analytics";
import { reverseGeocodeBatch } from "@/modules/tracking/tracking.geocode";

async function getHandler(req) {
  const { searchParams } = new URL(req.url);
  const employeeId = searchParams.get("employeeId");
  const institutionId = searchParams.get("institutionId");
  const date = searchParams.get("date");

  const conditions = [];
  if (employeeId) conditions.push(eq(employeeVisits.employeeId, employeeId));
  if (institutionId)
    conditions.push(eq(employeeVisits.institutionId, institutionId));
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const start = new Date(`${date}T00:00:00.000+05:30`);
    const end = new Date(`${date}T23:59:59.999+05:30`);
    conditions.push(gte(employeeVisits.checkInAt, start));
    conditions.push(lte(employeeVisits.checkInAt, end));
  }

  const query = db
    .select({
      id: employeeVisits.id,
      employeeId: employeeVisits.employeeId,
      employeeName: users.name,
      institutionId: employeeVisits.institutionId,
      institutionName: institutions.name,
      institutionAddress: institutions.address,
      institutionLatitude: institutions.latitude,
      institutionLongitude: institutions.longitude,
      sessionId: employeeVisits.sessionId,
      checkInAt: employeeVisits.checkInAt,
      checkOutAt: employeeVisits.checkOutAt,
      checkInLatitude: employeeVisits.checkInLatitude,
      checkInLongitude: employeeVisits.checkInLongitude,
      checkOutLatitude: employeeVisits.checkOutLatitude,
      checkOutLongitude: employeeVisits.checkOutLongitude,
      notes: employeeVisits.notes,
      status: employeeVisits.status,
    })
    .from(employeeVisits)
    .leftJoin(users, eq(employeeVisits.employeeId, users.id))
    .leftJoin(institutions, eq(employeeVisits.institutionId, institutions.id));

  const rawVisits = conditions.length
    ? await query
        .where(and(...conditions))
        .orderBy(desc(employeeVisits.checkInAt))
        .limit(150)
    : await query.orderBy(desc(employeeVisits.checkInAt)).limit(150);

  const checkInCoords = rawVisits
    .filter(
      (v) =>
        typeof v.checkInLatitude === "number" &&
        typeof v.checkInLongitude === "number",
    )
    .map((v) => ({
      latitude: v.checkInLatitude,
      longitude: v.checkInLongitude,
    }));
  const geo = await reverseGeocodeBatch(checkInCoords, 5);

  const visits = rawVisits.map((v) => ({
    ...v,
    ...computeVisitGeofence(v),
    checkInPlaceName:
      typeof v.checkInLatitude === "number" &&
      typeof v.checkInLongitude === "number"
        ? geo.getPlace(v.checkInLatitude, v.checkInLongitude)
        : null,
  }));

  return apiSuccess("Visits fetched", { visits });
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});
