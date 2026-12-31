import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { ROLES } from "../../lib/permissions.js";

export const MOBILE_ALLOWED_ROLES = new Set([ROLES.OUTSIDE_SALES]);
export const REFRESH_TOKEN_TTL_DAYS = 30;

export const mobileLoginSchema = z.object({
  email: z.string().trim().email("Valid email is required").max(255),
  password: z.string().min(1, "Password is required").max(200),
  deviceId: z.string().uuid().optional(),
});

export const mobileRefreshSchema = z.object({
  refreshToken: z.string().trim().min(20, "Refresh token is required").max(512),
});

export const mobileLogoutSchema = z.object({
  refreshToken: z.string().trim().min(20, "Refresh token is required").max(512),
});

export function isAuthorizedMobileRole(role) {
  return MOBILE_ALLOWED_ROLES.has(role);
}

export function generateRawRefreshToken() {
  return randomBytes(48).toString("base64url");
}

export function hashRefreshToken(rawToken) {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    team: user.team ?? null,
    phone: user.phone ?? null,
  };
}

export function apiSuccess(message, data = {}, status = 200, headers = {}) {
  return Response.json(
    {
      success: true,
      message,
      data,
    },
    { status, headers },
  );
}

export function apiError(message, code, status = 400, details = undefined, headers = {}) {
  return Response.json(
    {
      success: false,
      message,
      error: {
        code,
        ...(details ? { details } : {}),
      },
    },
    { status, headers },
  );
}
