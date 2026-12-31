import { jwtVerify, SignJWT } from "jose";
import { randomUUID } from "node:crypto";

export const MOBILE_JWT_ISSUER = "skillyards-api";
export const MOBILE_JWT_AUDIENCE = "skillyards-mobile";
export const MOBILE_ACCESS_TTL_SECONDS = 15 * 60; // 15 minutes

function getSigningKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required for session authentication");
  return new TextEncoder().encode(secret);
}

export function getMobileSigningKey() {
  const secret = process.env.MOBILE_JWT_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("MOBILE_JWT_SECRET (or JWT_SECRET) is required for mobile authentication");
  }
  return new TextEncoder().encode(secret);
}

/**
 * Decrypts and validates a JWT token.
 */
export async function decrypt(token, requestId = "unknown") {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getSigningKey(), {
      algorithms: ["HS256"],
    });
    return payload;
  } catch (error) {
    const logData = {
      event: "AUTH_DECRYPT_FAILURE",
      requestId,
      error: error.code || error.message,
      timestamp: new Date().toISOString(),
    };

    if (error.code === "ERR_JWT_EXPIRED") {
      console.warn("[AUTH] Token expired", logData);
    } else {
      console.error("[AUTH] Verification failed", logData);
    }

    return null;
  }
}

/**
 * Signs a short-lived HS256 access token for mobile clients.
 */
export async function signMobileAccessToken({ userId, role }) {
  return new SignJWT({
    userId,
    role,
    tokenType: "mobile_access",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer(MOBILE_JWT_ISSUER)
    .setAudience(MOBILE_JWT_AUDIENCE)
    .setExpirationTime(`${MOBILE_ACCESS_TTL_SECONDS}s`)
    .sign(getMobileSigningKey());
}

/**
 * Verifies a mobile Bearer access token (strict iss/aud/tokenType checks).
 */
export async function verifyMobileAccessToken(token, requestId = "unknown") {
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, getMobileSigningKey(), {
      algorithms: ["HS256"],
      issuer: MOBILE_JWT_ISSUER,
      audience: MOBILE_JWT_AUDIENCE,
    });
    if (payload?.tokenType !== "mobile_access" || !payload?.userId || !payload?.role) {
      return null;
    }
    return payload;
  } catch (error) {
    const logData = {
      event: "MOBILE_AUTH_VERIFY_FAILURE",
      requestId,
      error: error.code || error.message,
      timestamp: new Date().toISOString(),
    };
    if (error.code === "ERR_JWT_EXPIRED") {
      console.warn("[AUTH] Mobile access token expired", logData);
    } else {
      console.error("[AUTH] Mobile token verification failed", logData);
    }
    return null;
  }
}

/**
 * Standardized Context Generator.
 * Extracts requestId, adds timings, and returns session.
 */
export async function getRequestContext(req) {
  const startTime = Date.now();
  const suppliedId = req.headers.get("x-request-id");
  const requestId =
    suppliedId && /^[a-zA-Z0-9_-]{1,64}$/.test(suppliedId)
      ? suppliedId
      : randomUUID();

  const ctx = {
    requestId,
    startTime,
    session: null,
    log: (msg, data = {}) => {
      console.log(`[${requestId}] ${msg}`, {
        ...data,
        latencyMs: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      });
    },
    warn: (msg, data = {}) => {
      console.warn(`[${requestId}] ${msg}`, {
        ...data,
        latencyMs: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      });
    },
    error: (msg, data = {}) => {
      console.error(`[${requestId}] ${msg}`, {
        ...data,
        latencyMs: Date.now() - startTime,
        timestamp: new Date().toISOString(),
      });
    },
  };

  const authHeader = req.headers?.get?.("authorization");
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const bearerToken = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (bearerToken) {
      ctx.session = await verifyMobileAccessToken(bearerToken, requestId);
      ctx.authMethod = "bearer";
    }
    return ctx;
  }

  const cookie = req.cookies?.get?.("session")?.value;
  if (cookie) {
    ctx.session = await decrypt(cookie, requestId);
    ctx.authMethod = "cookie";
  }

  return ctx;
}
