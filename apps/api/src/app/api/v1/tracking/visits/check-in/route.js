import { and, desc, eq } from "drizzle-orm";
import {
  db,
  employeeTrackingSessions,
  employeeVisits,
  institutions,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { getIstDate } from "@/lib/ist";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingEmployee,
  checkInSchema,
} from "@/modules/tracking/tracking.schema";
import { invalidateDailyActivity } from "@/modules/tracking/tracking.redis";

async function postHandler(req, { ctx }) {
  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON payload", "INVALID_JSON", 400);
  }

  const parsed = checkInSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid check-in payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const userId = ctx.session.userId;
  const { institutionId, sessionId, latitude, longitude, notes } = parsed.data;

  const [inst] = await db
    .select({ id: institutions.id, isActive: institutions.isActive, name: institutions.name })
    .from(institutions)
    .where(eq(institutions.id, institutionId))
    .limit(1);

  if (!inst || !inst.isActive) {
    return apiError("Institution not found or inactive", "INSTITUTION_NOT_FOUND", 404);
  }

  let resolvedSessionId = sessionId || null;
  if (!resolvedSessionId) {
    const [active] = await db
      .select({ id: employeeTrackingSessions.id })
      .from(employeeTrackingSessions)
      .where(
        and(
          eq(employeeTrackingSessions.employeeId, userId),
          eq(employeeTrackingSessions.status, "ACTIVE"),
        ),
      )
      .orderBy(desc(employeeTrackingSessions.startedAt))
      .limit(1);
    resolvedSessionId = active?.id || null;
  }

  const [visit] = await db
    .insert(employeeVisits)
    .values({
      employeeId: userId,
      sessionId: resolvedSessionId,
      institutionId: inst.id,
      checkInAt: new Date(),
      checkInLatitude: latitude ?? null,
      checkInLongitude: longitude ?? null,
      notes: notes || null,
      status: "CHECKED_IN",
    })
    .returning();

  await invalidateDailyActivity(userId, getIstDate());

  ctx.log("VISIT_CHECKED_IN", {
    userId,
    visitId: visit.id,
    institutionId: inst.id,
  });

  return apiSuccess(
    "Checked in successfully",
    { visit: { ...visit, institutionName: inst.name } },
    201,
  );
}

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
