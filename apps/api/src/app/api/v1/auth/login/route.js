import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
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
  mobileLoginSchema,
  REFRESH_TOKEN_TTL_DAYS,
  sanitizeUser,
} from "@/modules/mobileAuth/mobileAuth.service";

const MOBILE_LOGIN_RATE_LIMIT = {
  prefix: "mobile-auth-login",
  burst: { limit: 10, windowMs: 60000 },
  hourly: { limit: 30 },
  daily: { limit: 100 },
};

async function postHandler(req, { ctx }) {
  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON payload", "INVALID_JSON", 400);
  }

  const parsed = mobileLoginSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid login payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const email = parsed.data.email.toLowerCase();
  const { password, deviceId } = parsed.data;

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user || !(await bcrypt.compare(password, user.password))) {
    ctx.warn("MOBILE_LOGIN_INVALID_CREDENTIALS");
    return apiError("Invalid email or password", "INVALID_CREDENTIALS", 401);
  }

  if (!isAuthorizedMobileRole(user.role)) {
    ctx.warn("MOBILE_LOGIN_UNAUTHORIZED_ROLE", { userId: user.id, role: user.role });
    return apiError(
      "Access denied. Field sales mobile app is restricted to OUTSIDE_SALES employees.",
      "FORBIDDEN_ROLE",
      403,
    );
  }

  // Optional deviceId binding: only bind if it belongs to this user and is active
  let boundDeviceId = null;
  if (deviceId) {
    const [device] = await db
      .select({ id: employeeTrackingDevices.id, isActive: employeeTrackingDevices.isActive })
      .from(employeeTrackingDevices)
      .where(
        and(
          eq(employeeTrackingDevices.id, deviceId),
          eq(employeeTrackingDevices.userId, user.id),
        ),
      )
      .limit(1);
    if (device?.isActive) {
      boundDeviceId = device.id;
    }
  }

  const accessToken = await signMobileAccessToken({
    userId: user.id,
    role: user.role,
  });

  const rawRefreshToken = generateRawRefreshToken();
  const tokenHash = hashRefreshToken(rawRefreshToken);
  const expiresAt = new Date(
    Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  );

  await db.insert(mobileRefreshTokens).values({
    userId: user.id,
    deviceId: boundDeviceId,
    tokenHash,
    expiresAt,
  });

  ctx.log("MOBILE_LOGIN_SUCCESS", { userId: user.id });

  return apiSuccess("Login successful", {
    accessToken,
    refreshToken: rawRefreshToken,
    tokenType: "Bearer",
    expiresIn: MOBILE_ACCESS_TTL_SECONDS,
    user: sanitizeUser(user),
  });
}

export const POST = createProtectedRoute(postHandler, {
  isPublic: true,
  policy: publicAllow,
  rateLimit: MOBILE_LOGIN_RATE_LIMIT,
});
