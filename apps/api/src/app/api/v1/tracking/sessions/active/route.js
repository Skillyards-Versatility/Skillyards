import { and, desc, eq } from "drizzle-orm";
import { db, employeeTrackingSessions } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import { canAccessTrackingEmployee } from "@/modules/tracking/tracking.schema";

async function getHandler(req, { ctx }) {
  const [active] = await db
    .select({
      id: employeeTrackingSessions.id,
      status: employeeTrackingSessions.status,
      startedAt: employeeTrackingSessions.startedAt,
      deviceId: employeeTrackingSessions.deviceId,
    })
    .from(employeeTrackingSessions)
    .where(
      and(
        eq(employeeTrackingSessions.employeeId, ctx.session.userId),
        eq(employeeTrackingSessions.status, "ACTIVE"),
      ),
    )
    .orderBy(desc(employeeTrackingSessions.startedAt))
    .limit(1);

  return apiSuccess("Active session checked", active || null);
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
