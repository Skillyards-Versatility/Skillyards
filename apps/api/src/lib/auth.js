import { jwtVerify } from "jose";
import { randomUUID } from "node:crypto";

function getSigningKey() {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is required for session authentication");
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

  const cookie = req.cookies?.get?.("session")?.value;
  if (cookie) {
    ctx.session = await decrypt(cookie, requestId);
  }

  return ctx;
}
