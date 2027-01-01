import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, employeeTrackingSessions, users } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import { canAccessTrackingAdmin } from "@/modules/tracking/tracking.schema";

async function getHandler(req) {
  const { searchParams } = new URL(req.url);
  const employeeId = searchParams.get("employeeId");
  const date = searchParams.get("date"); // YYYY-MM-DD

  const conditions = [];
  if (employeeId) {
    conditions.push(eq(employeeTrackingSessions.employeeId, employeeId));
  }
  if (date && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const start = new Date(`${date}T00:00:00.000+05:30`);
    const end = new Date(`${date}T23:59:59.999+05:30`);
    conditions.push(gte(employeeTrackingSessions.startedAt, start));
    conditions.push(lte(employeeTrackingSessions.startedAt, end));
  }

  const query = db
    .select({
      id: employeeTrackingSessions.id,
      employeeId: employeeTrackingSessions.employeeId,
      employeeName: users.name,
      employeeEmail: users.email,
      deviceId: employeeTrackingSessions.deviceId,
      startedAt: employeeTrackingSessions.startedAt,
      endedAt: employeeTrackingSessions.endedAt,
      status: employeeTrackingSessions.status,
    })
    .from(employeeTrackingSessions)
    .leftJoin(users, eq(employeeTrackingSessions.employeeId, users.id));

  const sessions = conditions.length
    ? await query
        .where(and(...conditions))
        .orderBy(desc(employeeTrackingSessions.startedAt))
        .limit(100)
    : await query.orderBy(desc(employeeTrackingSessions.startedAt)).limit(100);

  return apiSuccess("Sessions fetched", { sessions });
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});
