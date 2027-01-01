import { and, asc, eq } from "drizzle-orm";
import {
  db,
  employeeLocationHistory,
  employeeTrackingSessions,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { getIstDate } from "@/lib/ist";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingEmployee,
  computeRouteDistanceMeters,
  endSessionSchema,
} from "@/modules/tracking/tracking.schema";
import {
  clearLiveLocation,
  invalidateCachedSession,
  invalidateDailyActivity,
} from "@/modules/tracking/tracking.redis";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function postHandler(req, { context, ctx }) {
  const { id } = (await context?.params) || {};
  if (!id || !UUID_REGEX.test(id)) {
    return apiError("Invalid session ID", "INVALID_SESSION_ID", 400);
  }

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
  const endedAt = parsed.data.endedAt ? new Date(parsed.data.endedAt) : new Date();

  const [ended] = await db
    .update(employeeTrackingSessions)
    .set({
      endedAt,
      status: "ENDED",
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(employeeTrackingSessions.id, id),
        eq(employeeTrackingSessions.employeeId, userId),
        eq(employeeTrackingSessions.status, "ACTIVE"),
      ),
    )
    .returning();

  await Promise.all([
    clearLiveLocation(userId),
    invalidateCachedSession(id),
    invalidateDailyActivity(userId, getIstDate()),
  ]);

  if (!ended) {
    return apiError("Active duty session not found", "NO_ACTIVE_SESSION", 404);
  }

  const points = await db
    .select({
      latitude: employeeLocationHistory.latitude,
      longitude: employeeLocationHistory.longitude,
    })
    .from(employeeLocationHistory)
    .where(eq(employeeLocationHistory.sessionId, ended.id))
    .orderBy(asc(employeeLocationHistory.capturedAt));

  const durationMinutes = Math.max(
    0,
    Math.round(
      (new Date(ended.endedAt).getTime() - new Date(ended.startedAt).getTime()) /
        60000,
    ),
  );
  const distanceMeters = computeRouteDistanceMeters(points);

  ctx.log("TRACKING_SESSION_ENDED", {
    userId,
    sessionId: ended.id,
    durationMinutes,
    distanceMeters,
  });

  return apiSuccess("Field duty ended", {
    id: ended.id,
    status: ended.status,
    startedAt: ended.startedAt,
    endedAt: ended.endedAt,
    durationMinutes,
    distanceMeters,
  });
}

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
