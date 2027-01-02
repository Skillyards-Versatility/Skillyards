import { desc, eq, inArray } from "drizzle-orm";
import {
  db,
  employeeLocationHistory,
  employeeTrackingSessions,
  users,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import { canAccessTrackingAdmin } from "@/modules/tracking/tracking.schema";
import {
  getAllLiveLocations,
  getCachedAdminJson,
  setCachedAdminJson,
} from "@/modules/tracking/tracking.redis";
import { reverseGeocodeBatch } from "@/modules/tracking/tracking.geocode";

const ADMIN_LIVE_CACHE_KEY = "field_sales:admin:live:v1";

async function getHandler() {
  const cached = await getCachedAdminJson(ADMIN_LIVE_CACHE_KEY);
  if (cached) {
    return apiSuccess("Live field sales status fetched", cached);
  }
  const [liveLocations, activeSessions, fieldReps] = await Promise.all([
    getAllLiveLocations(),
    db
      .select({
        sessionId: employeeTrackingSessions.id,
        employeeId: employeeTrackingSessions.employeeId,
        startedAt: employeeTrackingSessions.startedAt,
        deviceId: employeeTrackingSessions.deviceId,
        employeeName: users.name,
        employeeEmail: users.email,
        employeePhone: users.phone,
      })
      .from(employeeTrackingSessions)
      .leftJoin(users, eq(employeeTrackingSessions.employeeId, users.id))
      .where(eq(employeeTrackingSessions.status, "ACTIVE"))
      .orderBy(desc(employeeTrackingSessions.startedAt)),
    db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        lastSeenAt: users.lastSeenAt,
      })
      .from(users)
      .where(eq(users.role, "OUTSIDE_SALES")),
  ]);

  const liveByUser = new Map(liveLocations.map((l) => [l.userId, l]));
  const sessionByUser = new Map(activeSessions.map((s) => [s.employeeId, s]));

  // Fallback to latest DB point if an active session's Redis live key expired
  const missingLiveSessionIds = activeSessions
    .filter((s) => !liveByUser.has(s.employeeId))
    .map((s) => s.sessionId);

  if (missingLiveSessionIds.length > 0) {
    const dbPoints = await db
      .select({
        employeeId: employeeLocationHistory.employeeId,
        sessionId: employeeLocationHistory.sessionId,
        latitude: employeeLocationHistory.latitude,
        longitude: employeeLocationHistory.longitude,
        accuracy: employeeLocationHistory.accuracy,
        speed: employeeLocationHistory.speed,
        heading: employeeLocationHistory.heading,
        capturedAt: employeeLocationHistory.capturedAt,
      })
      .from(employeeLocationHistory)
      .where(inArray(employeeLocationHistory.sessionId, missingLiveSessionIds))
      .orderBy(desc(employeeLocationHistory.capturedAt))
      .limit(50);

    for (const pt of dbPoints) {
      if (!liveByUser.has(pt.employeeId)) {
        liveByUser.set(pt.employeeId, {
          userId: pt.employeeId,
          sessionId: pt.sessionId,
          latitude: pt.latitude,
          longitude: pt.longitude,
          accuracy: pt.accuracy,
          speed: pt.speed,
          heading: pt.heading,
          capturedAt: pt.capturedAt,
          updatedAt: pt.capturedAt,
          fromDbFallback: true,
        });
      }
    }
  }

  const geo = await reverseGeocodeBatch([...liveByUser.values()], 5);
  const nowMs = Date.now();

  const enrichedLive = [...liveByUser.values()].map((loc) => {
    const ts = new Date(loc.capturedAt || loc.updatedAt).getTime();
    const staleMinutes = Number.isFinite(ts)
      ? Math.max(0, Math.round((nowMs - ts) / 60000))
      : null;
    return {
      ...loc,
      placeName: geo.getPlace(loc.latitude, loc.longitude),
      staleMinutes,
      isMoving: typeof loc.speed === "number" ? loc.speed >= 0.8 : false,
    };
  });

  const enrichedLiveByUser = new Map(enrichedLive.map((l) => [l.userId, l]));

  const employees = fieldReps.map((rep) => {
    const live = enrichedLiveByUser.get(rep.id) || null;
    const activeSession = sessionByUser.get(rep.id) || null;
    return {
      ...rep,
      isOnDuty: !!activeSession,
      activeSession,
      liveLocation: live,
    };
  });

  const payload = {
    liveLocations: enrichedLive,
    activeSessions,
    employees,
  };
  await setCachedAdminJson(ADMIN_LIVE_CACHE_KEY, payload, 10);

  return apiSuccess("Live field sales status fetched", payload);
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});
