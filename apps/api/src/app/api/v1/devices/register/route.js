import { and, eq } from "drizzle-orm";
import { db, employeeTrackingDevices } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import {
  apiError,
  apiSuccess,
  isAuthorizedMobileRole,
} from "@/modules/mobileAuth/mobileAuth.service";
import {
  registerDeviceSchema,
  serializeDevice,
} from "@/modules/devices/devices.schema";

async function postHandler(req, { ctx }) {
  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON payload", "INVALID_JSON", 400);
  }

  const parsed = registerDeviceSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid device payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const { deviceIdentifier, deviceName, platform, osVersion, appVersion } =
    parsed.data;
  const userId = ctx.session.userId;
  const now = new Date();

  const [existing] = await db
    .select()
    .from(employeeTrackingDevices)
    .where(
      and(
        eq(employeeTrackingDevices.userId, userId),
        eq(employeeTrackingDevices.deviceIdentifier, deviceIdentifier),
      ),
    )
    .limit(1);

  if (existing) {
    const [updated] = await db
      .update(employeeTrackingDevices)
      .set({
        deviceName: deviceName ?? existing.deviceName,
        platform,
        osVersion: osVersion ?? existing.osVersion,
        appVersion: appVersion ?? existing.appVersion,
        isActive: true,
        revokedAt: null,
        lastActiveAt: now,
        updatedAt: now,
      })
      .where(eq(employeeTrackingDevices.id, existing.id))
      .returning();

    ctx.log("DEVICE_UPDATED", { userId, deviceId: updated.id });
    return apiSuccess("Device registered successfully", {
      device: serializeDevice(updated),
    });
  }

  const [created] = await db
    .insert(employeeTrackingDevices)
    .values({
      userId,
      deviceIdentifier,
      deviceName: deviceName ?? null,
      platform,
      osVersion: osVersion ?? null,
      appVersion: appVersion ?? null,
      isActive: true,
      registeredAt: now,
      lastActiveAt: now,
    })
    .returning();

  ctx.log("DEVICE_REGISTERED", { userId, deviceId: created.id });
  return apiSuccess(
    "Device registered successfully",
    { device: serializeDevice(created) },
    201,
  );
}

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: isAuthorizedMobileRole(session?.role),
    reason: "MOBILE_OUTSIDE_SALES_ONLY",
  }),
});
