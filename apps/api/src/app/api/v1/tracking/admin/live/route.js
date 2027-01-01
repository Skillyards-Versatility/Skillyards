import { desc, eq } from "drizzle-orm";
import { db, employeeTrackingSessions, users } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import { canAccessTrackingAdmin } from "@/modules/tracking/tracking.schema";
import { getAllLiveLocations } from "@/modules/tracking/tracking.redis";

async function getHandler() {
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

  const employees = fieldReps.map((rep) => {
    const live = liveByUser.get(rep.id) || null;
    const activeSession = sessionByUser.get(rep.id) || null;
    return {
      ...rep,
      isOnDuty: !!activeSession,
      activeSession,
      liveLocation: live,
    };
  });

  return apiSuccess("Live field sales status fetched", {
    liveLocations,
    activeSessions,
    employees,
  });
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});
