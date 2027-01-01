import { and, eq, isNull } from "drizzle-orm";
import { db, users, mobileRefreshTokens, employeeTrackingDevices } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { signMobileAccessToken, MOBILE_ACCESS_TTL_SECONDS } from "@/lib/auth";
import { publicAllow } from "@/lib/permissions";
import {
  apiError,
  apiSuccess,
  generateRawRefreshToken,
  hashRefreshToken,
  isAuthorizedMobileRole,
  mobileRefreshSchema,
  REFRESH_TOKEN_TTL_DAYS,
  sanitizeUser,
} from "@/modules/mobileAuth/mobileAuth.service";

const MOBILE_REFRESH_RATE_LIMIT = {
  prefix: "mobile-auth-refresh",
  burst: { limit: 20, windowMs: 60000 },
  hourly: { limit: 120 },
  daily: { limit: 500 },
};

async function postHandler(req, { ctx }) {
  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON payload", "INVALID_JSON", 400);
  }

  const parsed = mobileRefreshSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid refresh payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const incomingHash = hashRefreshToken(parsed.data.refreshToken);
  const now = new Date();

  const result = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(mobileRefreshTokens)
      .where(eq(mobileRefreshTokens.tokenHash, incomingHash))
      .limit(1);

    if (!existing) {
      return { error: apiError("Invalid refresh token", "INVALID_REFRESH_TOKEN", 401) };
    }

    // Reuse detection: if already revoked, revoke all active tokens for this user
    if (existing.revokedAt) {
      await tx
        .update(mobileRefreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(mobileRefreshTokens.userId, existing.userId),
            isNull(mobileRefreshTokens.revokedAt),
          ),
        );
      return {
        warn: ["MOBILE_REFRESH_TOKEN_REUSE_DETECTED", { userId: existing.userId, tokenId: existing.id }],
        error: apiError(
          "Refresh token has been revoked. Please log in again.",
          "REFRESH_TOKEN_REUSED",
          401,
        ),
      };
    }

    // Atomic claim: prevents concurrent refresh race conditions
    const [claimed] = await tx
      .update(mobileRefreshTokens)
      .set({ revokedAt: now, lastUsedAt: now })
      .where(
        and(
          eq(mobileRefreshTokens.id, existing.id),
          isNull(mobileRefreshTokens.revokedAt),
        ),
      )
      .returning();

    if (!claimed) {
      await tx
        .update(mobileRefreshTokens)
        .set({ revokedAt: now })
        .where(
          and(
            eq(mobileRefreshTokens.userId, existing.userId),
            isNull(mobileRefreshTokens.revokedAt),
          ),
        );
      return {
        warn: ["MOBILE_REFRESH_CONCURRENT_REUSE", { userId: existing.userId, tokenId: existing.id }],
        error: apiError(
          "Refresh token has already been used. Please log in again.",
          "REFRESH_TOKEN_REUSED",
          401,
        ),
      };
    }

    if (new Date(claimed.expiresAt).getTime() <= now.getTime()) {
      return {
        error: apiError(
          "Refresh token expired. Please log in again.",
          "REFRESH_TOKEN_EXPIRED",
          401,
        ),
      };
    }

    // If bound to a device, verify device is still active and not revoked
    if (claimed.deviceId) {
      const [device] = await tx
        .select({
          id: employeeTrackingDevices.id,
          isActive: employeeTrackingDevices.isActive,
          revokedAt: employeeTrackingDevices.revokedAt,
        })
        .from(employeeTrackingDevices)
        .where(
          and(
            eq(employeeTrackingDevices.id, claimed.deviceId),
            eq(employeeTrackingDevices.userId, claimed.userId),
          ),
        )
        .limit(1);

      if (!device || !device.isActive || device.revokedAt) {
        return {
          error: apiError(
            "Device has been revoked. Please register device again.",
            "DEVICE_REVOKED",
            403,
          ),
        };
      }
    }

    const [user] = await tx
      .select()
      .from(users)
      .where(eq(users.id, claimed.userId))
      .limit(1);

    if (!user || !isAuthorizedMobileRole(user.role)) {
      return {
        error: apiError(
          "Account is not authorized for field sales mobile access",
          "FORBIDDEN_ROLE",
          403,
        ),
      };
    }

    const newRawRefreshToken = generateRawRefreshToken();
    const newHash = hashRefreshToken(newRawRefreshToken);
    const newExpiresAt = new Date(
      now.getTime() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    );

    const [inserted] = await tx
      .insert(mobileRefreshTokens)
      .values({
        userId: user.id,
        deviceId: claimed.deviceId,
        tokenHash: newHash,
        expiresAt: newExpiresAt,
      })
      .returning({ id: mobileRefreshTokens.id });

    await tx
      .update(mobileRefreshTokens)
      .set({ replacedByTokenId: inserted.id })
      .where(eq(mobileRefreshTokens.id, claimed.id));

    return { user, newRawRefreshToken };
  });

  if (result.warn) {
    ctx.warn(...result.warn);
  }
  if (result.error) {
    return result.error;
  }

  const accessToken = await signMobileAccessToken({
    userId: result.user.id,
    role: result.user.role,
  });

  ctx.log("MOBILE_TOKEN_REFRESHED", { userId: result.user.id });

  return apiSuccess("Token refreshed successfully", {
    accessToken,
    refreshToken: result.newRawRefreshToken,
    tokenType: "Bearer",
    expiresIn: MOBILE_ACCESS_TTL_SECONDS,
    user: sanitizeUser(result.user),
  });
}

export const POST = createProtectedRoute(postHandler, {
  isPublic: true,
  policy: publicAllow,
  rateLimit: MOBILE_REFRESH_RATE_LIMIT,
});
