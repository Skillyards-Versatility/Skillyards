import { and, asc, eq, gte, lte } from "drizzle-orm";
import {
  db,
  employeeLocationHistory,
  employeeTrackingSessions,
  employeeVisits,
  institutions,
  users,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingAdmin,
  computeRouteDistanceKm,
} from "@/modules/tracking/tracking.schema";
import {
  computeVisitGeofence,
  detectRouteStops,
} from "@/modules/tracking/tracking.analytics";
import {
  getCachedAdminJson,
  setCachedAdminJson,
} from "@/modules/tracking/tracking.redis";

function defaultFromIstDate(daysAgo = 7) {
  const d = new Date(Date.now() - daysAgo * 86400000 + 5.5 * 3600000);
  return d.toISOString().slice(0, 10);
}

async function getHandler(req) {
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from") || defaultFromIstDate(7);
  const to = searchParams.get("to") || "";

  const cacheKey = `field_sales:admin:reports:${from}:${to || "latest"}`;
  const cached = await getCachedAdminJson(cacheKey);
  if (cached) {
    return apiSuccess("Field sales report fetched", cached);
  }

  const sessionConds = [];
  const visitConds = [];
  const pointConds = [];
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    const start = new Date(`${from}T00:00:00.000+05:30`);
    sessionConds.push(gte(employeeTrackingSessions.startedAt, start));
    visitConds.push(gte(employeeVisits.checkInAt, start));
    pointConds.push(gte(employeeLocationHistory.capturedAt, start));
  }
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    const end = new Date(`${to}T23:59:59.999+05:30`);
    sessionConds.push(lte(employeeTrackingSessions.startedAt, end));
    visitConds.push(lte(employeeVisits.checkInAt, end));
    pointConds.push(lte(employeeLocationHistory.capturedAt, end));
  }

  const visitBaseQuery = db
    .select({
      id: employeeVisits.id,
      employeeId: employeeVisits.employeeId,
      status: employeeVisits.status,
      checkInLatitude: employeeVisits.checkInLatitude,
      checkInLongitude: employeeVisits.checkInLongitude,
      institutionLatitude: institutions.latitude,
      institutionLongitude: institutions.longitude,
    })
    .from(employeeVisits)
    .leftJoin(institutions, eq(employeeVisits.institutionId, institutions.id));

  const pointBaseQuery = db
    .select({
      employeeId: employeeLocationHistory.employeeId,
      sessionId: employeeLocationHistory.sessionId,
      latitude: employeeLocationHistory.latitude,
      longitude: employeeLocationHistory.longitude,
      capturedAt: employeeLocationHistory.capturedAt,
    })
    .from(employeeLocationHistory);

  const [reps, sessions, visits, points] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email, phone: users.phone })
      .from(users)
      .where(eq(users.role, "OUTSIDE_SALES")),
    sessionConds.length
      ? db.select().from(employeeTrackingSessions).where(and(...sessionConds))
      : db.select().from(employeeTrackingSessions),
    visitConds.length
      ? visitBaseQuery.where(and(...visitConds))
      : visitBaseQuery,
    pointConds.length
      ? pointBaseQuery
          .where(and(...pointConds))
          .orderBy(asc(employeeLocationHistory.capturedAt))
          .limit(10000)
      : pointBaseQuery
          .orderBy(asc(employeeLocationHistory.capturedAt))
          .limit(10000),
  ]);

  const report = reps.map((rep) => {
    const repSessions = sessions.filter((s) => s.employeeId === rep.id);
    const repVisits = visits.filter((v) => v.employeeId === rep.id);
    const repPoints = points.filter((p) => p.employeeId === rep.id);

    let totalMinutes = 0;
    for (const s of repSessions) {
      const end = s.endedAt ? new Date(s.endedAt).getTime() : Date.now();
      const start = new Date(s.startedAt).getTime();
      if (end > start) totalMinutes += Math.round((end - start) / 60000);
    }

    // Group points by session so distance/stops don't bridge across separate days/shifts
    const ptsBySession = new Map();
    for (const pt of repPoints) {
      if (!ptsBySession.has(pt.sessionId)) ptsBySession.set(pt.sessionId, []);
      ptsBySession.get(pt.sessionId).push(pt);
    }

    let totalDistanceKm = 0;
    let idleMinutes = 0;
    let movingMinutes = 0;
    let stopsCount = 0;

    for (const sessPts of ptsBySession.values()) {
      totalDistanceKm += computeRouteDistanceKm(sessPts);
      const stopStats = detectRouteStops(sessPts);
      idleMinutes += stopStats.idleMinutes;
      movingMinutes += stopStats.movingMinutes;
      stopsCount += stopStats.stops.length;
    }

    let verifiedVisits = 0;
    let mismatchedVisits = 0;
    for (const v of repVisits) {
      const { verificationStatus } = computeVisitGeofence(v);
      if (verificationStatus === "VERIFIED") verifiedVisits += 1;
      else if (verificationStatus === "MISMATCH") mismatchedVisits += 1;
    }

    return {
      employeeId: rep.id,
      name: rep.name,
      email: rep.email,
      phone: rep.phone,
      totalSessions: repSessions.length,
      activeSessions: repSessions.filter((s) => s.status === "ACTIVE").length,
      totalHours: Number((totalMinutes / 60).toFixed(1)),
      totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
      movingMinutes,
      idleMinutes,
      stopsCount,
      totalVisits: repVisits.length,
      completedVisits: repVisits.filter((v) => v.status === "CHECKED_OUT").length,
      verifiedVisits,
      mismatchedVisits,
      firstPingAt: repPoints[0]?.capturedAt || null,
      lastPingAt: repPoints[repPoints.length - 1]?.capturedAt || null,
    };
  });

  const payload = { report, from, to: to || null };
  await setCachedAdminJson(cacheKey, payload, 60);

  return apiSuccess("Field sales report fetched", payload);
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});
