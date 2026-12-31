import { and, eq, isNull } from "drizzle-orm";
import { db, employeeTrackingDevices, mobileRefreshTokens } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import {
  apiError,
  apiSuccess,
  isAuthorizedMobileRole,
} from "@/modules/mobileAuth/mobileAuth.service";
import { serializeDevice } from "@/modules/devices/devices.schema";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function deleteHandler(req, { context, ctx }) {
  const { id } = (await context?.params) || {};
  if (!id || !UUID_REGEX.test(id)) {
    return apiError("Invalid device ID", "INVALID_DEVICE_ID", 400);
  }

  const now = new Date();
  const [revoked] = await db
    .update(employeeTrackingDevices)
    .set({
      isActive: false,
      revokedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(employeeTrackingDevices.id, id),
        eq(employeeTrackingDevices.userId, ctx.session.userId),
      ),
    )
    .returning();

  if (!revoked) {
    return apiError("Device not found", "DEVICE_NOT_FOUND", 404);
  }

  await db
    .update(mobileRefreshTokens)
    .set({ revokedAt: now })
    .where(
      and(
        eq(mobileRefreshTokens.deviceId, id),
        eq(mobileRefreshTokens.userId, ctx.session.userId),
        isNull(mobileRefreshTokens.revokedAt),
      ),
    );

  ctx.log("DEVICE_REVOKED", { userId: ctx.session.userId, deviceId: id });
  return apiSuccess("Device revoked successfully", {
    device: serializeDevice(revoked),
  });
}

export const DELETE = createProtectedRoute(deleteHandler, {
  policy: (session) => ({
    authorized: isAuthorizedMobileRole(session?.role),
    reason: "MOBILE_OUTSIDE_SALES_ONLY",
  }),
});
