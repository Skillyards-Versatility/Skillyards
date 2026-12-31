import { and, desc, eq } from "drizzle-orm";
import {
  db,
  employeeTrackingDevices,
  employeeTrackingSessions,
  users,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { getIstDate } from "@/lib/ist";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingEmployee,
  startSessionSchema,
} from "@/modules/tracking/tracking.schema";
import {
  cacheActiveSession,
  invalidateDailyActivity,
} from "@/modules/tracking/tracking.redis";

async function postHandler(req, { ctx }) {
  let body = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const parsed = startSessionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid start session payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const userId = ctx.session.userId;

  // Idempotent: if an ACTIVE session already exists, return it
  const [existingActive] = await db
    .select()
    .from(employeeTrackingSessions)
    .where(
      and(
        eq(employeeTrackingSessions.employeeId, userId),
        eq(employeeTrackingSessions.status, "ACTIVE"),
      ),
    )
    .orderBy(desc(employeeTrackingSessions.startedAt))
    .limit(1);

  if (existingActive) {
    return apiSuccess("Active duty session resumed", {
      id: existingActive.id,
      status: existingActive.status,
      startedAt: existingActive.startedAt,
      session: existingActive,
    });
  }

  let validDeviceId = null;
  if (parsed.data.deviceId) {
    const [dev] = await db
      .select({
        id: employeeTrackingDevices.id,
        isActive: employeeTrackingDevices.isActive,
      })
      .from(employeeTrackingDevices)
      .where(
        and(
          eq(employeeTrackingDevices.id, parsed.data.deviceId),
          eq(employeeTrackingDevices.userId, userId),
        ),
      )
      .limit(1);
    if (!dev || !dev.isActive) {
      return apiError("Device is invalid or revoked", "DEVICE_REVOKED", 403);
    }
    validDeviceId = dev.id;
  }

  const [created] = await db
    .insert(employeeTrackingSessions)
    .values({
      employeeId: userId,
      deviceId: validDeviceId,
      startedAt: parsed.data.startedAt ? new Date(parsed.data.startedAt) : new Date(),
      status: "ACTIVE",
    })
    .returning();

  const [userRow] = await db
    .select({ name: users.name, email: users.email, phone: users.phone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  await Promise.all([
    cacheActiveSession(created.id, {
      id: created.id,
      employeeId: userId,
      deviceId: validDeviceId,
      status: "ACTIVE",
      userName: userRow?.name || "Field Rep",
      userEmail: userRow?.email || null,
      userPhone: userRow?.phone || null,
    }),
    invalidateDailyActivity(userId, getIstDate()),
  ]);

  ctx.log("TRACKING_SESSION_STARTED", { userId, sessionId: created.id });
  return apiSuccess(
    "Field duty started",
    {
      id: created.id,
      status: created.status,
      startedAt: created.startedAt,
      session: created,
    },
    201,
  );
}

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
