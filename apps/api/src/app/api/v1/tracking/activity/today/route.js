import { and, asc, eq, gte, lte } from "drizzle-orm";
import {
  db,
  employeeLocationHistory,
  employeeTrackingSessions,
  employeeVisits,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { getIstDate } from "@/lib/ist";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingEmployee,
  computeRouteDistanceMeters,
} from "@/modules/tracking/tracking.schema";
import {
  getCachedDailyActivity,
  setCachedDailyActivity,
} from "@/modules/tracking/tracking.redis";

async function getHandler(req, { ctx }) {
  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get("date");
  const targetDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getIstDate();
  const userId = ctx.session.userId;

  const cached = await getCachedDailyActivity(userId, targetDate);
  if (cached) {
    return apiSuccess("Daily activity summary fetched", cached);
  }

  const start = new Date(`${targetDate}T00:00:00.000+05:30`);
  const end = new Date(`${targetDate}T23:59:59.999+05:30`);

  const [sessions, points, visits] = await Promise.all([
    db
      .select()
      .from(employeeTrackingSessions)
      .where(
        and(
          eq(employeeTrackingSessions.employeeId, userId),
          gte(employeeTrackingSessions.startedAt, start),
          lte(employeeTrackingSessions.startedAt, end),
        ),
      )
      .orderBy(asc(employeeTrackingSessions.startedAt)),
    db
      .select({
        latitude: employeeLocationHistory.latitude,
        longitude: employeeLocationHistory.longitude,
        receivedAt: employeeLocationHistory.receivedAt,
      })
      .from(employeeLocationHistory)
      .where(
        and(
          eq(employeeLocationHistory.employeeId, userId),
          gte(employeeLocationHistory.capturedAt, start),
          lte(employeeLocationHistory.capturedAt, end),
        ),
      )
      .orderBy(asc(employeeLocationHistory.capturedAt)),
    db
      .select({ id: employeeVisits.id })
      .from(employeeVisits)
      .where(
        and(
          eq(employeeVisits.employeeId, userId),
          gte(employeeVisits.checkInAt, start),
          lte(employeeVisits.checkInAt, end),
        ),
      ),
  ]);

  let dutyStatus = "not_started";
  let dutyStartedAt = null;
  let dutyEndedAt = null;
  let workingMinutes = 0;

  if (sessions.length > 0) {
    dutyStartedAt = sessions[0].startedAt;
    const active = sessions.find((s) => s.status === "ACTIVE");
    if (active) {
      dutyStatus = "active";
    } else {
      dutyStatus = "ended";
      dutyEndedAt = sessions[sessions.length - 1].endedAt;
    }

    for (const s of sessions) {
      const sEnd = s.endedAt ? new Date(s.endedAt).getTime() : Date.now();
      const sStart = new Date(s.startedAt).getTime();
      if (sEnd > sStart) {
        workingMinutes += Math.round((sEnd - sStart) / 60000);
      }
    }
  }

  let lastSyncedAt = null;
  if (points.length > 0) {
    lastSyncedAt = points.reduce(
      (latest, p) =>
        new Date(p.receivedAt) > new Date(latest) ? p.receivedAt : latest,
      points[0].receivedAt,
    );
  }

  const summary = {
    dutyStatus,
    dutyStartedAt,
    dutyEndedAt,
    workingMinutes,
    distanceMeters: computeRouteDistanceMeters(points),
    visitsCount: visits.length,
    lastSyncedAt,
  };

  await setCachedDailyActivity(userId, targetDate, summary);

  return apiSuccess("Daily activity summary fetched", summary);
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
