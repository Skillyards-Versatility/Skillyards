import { and, eq } from "drizzle-orm";
import { db, employeeTrackingSessions } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { getIstDate } from "@/lib/ist";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingEmployee,
  endSessionSchema,
} from "@/modules/tracking/tracking.schema";
import {
  clearLiveLocation,
  invalidateCachedSession,
  invalidateDailyActivity,
} from "@/modules/tracking/tracking.redis";

async function postHandler(req, { ctx }) {
  let body = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const parsed = endSessionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid end session payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const userId = ctx.session.userId;
  const now = new Date();

  const whereClause = parsed.data.sessionId
    ? and(
        eq(employeeTrackingSessions.id, parsed.data.sessionId),
        eq(employeeTrackingSessions.employeeId, userId),
        eq(employeeTrackingSessions.status, "ACTIVE"),
      )
    : and(
        eq(employeeTrackingSessions.employeeId, userId),
        eq(employeeTrackingSessions.status, "ACTIVE"),
      );

  const [ended] = await db
    .update(employeeTrackingSessions)
    .set({
      endedAt: now,
      status: "COMPLETED",
      updatedAt: now,
    })
    .where(whereClause)
    .returning();

  await Promise.all([
    clearLiveLocation(userId),
    ended ? invalidateCachedSession(ended.id) : Promise.resolve(),
    invalidateDailyActivity(userId, getIstDate()),
  ]);

  if (!ended) {
    return apiError("No active duty session found", "NO_ACTIVE_SESSION", 404);
  }

  ctx.log("TRACKING_SESSION_ENDED", { userId, sessionId: ended.id });
  return apiSuccess("Field duty ended", { session: ended });
}

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
