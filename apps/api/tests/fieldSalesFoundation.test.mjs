import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SignJWT } from "jose";
import { getTableConfig } from "drizzle-orm/pg-core";

process.env.JWT_SECRET =
  process.env.JWT_SECRET || "test-only-jwt-secret-key-32-chars-min";

import {
  decrypt,
  getRequestContext,
  MOBILE_JWT_AUDIENCE,
  MOBILE_JWT_ISSUER,
  signMobileAccessToken,
  verifyMobileAccessToken,
} from "../src/lib/auth.js";
import {
  apiError,
  apiSuccess,
  generateRawRefreshToken,
  hashRefreshToken,
  isAuthorizedMobileRole,
  mobileLoginSchema,
  mobileLogoutSchema,
  mobileRefreshSchema,
  sanitizeUser,
} from "../src/modules/mobileAuth/mobileAuth.service.js";
import {
  registerDeviceSchema,
  serializeDevice,
} from "../src/modules/devices/devices.schema.js";
import {
  employeeLocationHistory,
  employeeTrackingDevices,
  employeeTrackingSessions,
  employeeVisits,
  institutions,
  mobileRefreshTokens,
} from "../../../packages/db/src/schema/fieldSales.js";

function makeMockReq({ headers = {}, cookies = {} } = {}) {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
  );
  return {
    headers: {
      get: (name) => lower[name.toLowerCase()] ?? null,
    },
    cookies: {
      get: (name) =>
        cookies[name] !== undefined ? { value: cookies[name] } : undefined,
    },
  };
}

describe("Mobile & Web Authentication", () => {
  it("signs and verifies a valid OUTSIDE_SALES mobile access token via Bearer header", async () => {
    const userId = "11111111-1111-4111-8111-111111111111";
    const token = await signMobileAccessToken({
      userId,
      role: "OUTSIDE_SALES",
    });

    const payload = await verifyMobileAccessToken(token, "req-1");
    assert.equal(payload.userId, userId);
    assert.equal(payload.role, "OUTSIDE_SALES");
    assert.equal(payload.iss, MOBILE_JWT_ISSUER);
    assert.equal(payload.aud, MOBILE_JWT_AUDIENCE);
    assert.equal(payload.tokenType, "mobile_access");

    const ctx = await getRequestContext(
      makeMockReq({ headers: { Authorization: `Bearer ${token}` } }),
    );
    assert.equal(ctx.authMethod, "bearer");
    assert.equal(ctx.session?.userId, userId);
    assert.equal(ctx.session?.role, "OUTSIDE_SALES");
  });

  it("rejects expired mobile access token", async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET);
    const expiredToken = await new SignJWT({
      userId: "11111111-1111-4111-8111-111111111111",
      role: "OUTSIDE_SALES",
      tokenType: "mobile_access",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuer(MOBILE_JWT_ISSUER)
      .setAudience(MOBILE_JWT_AUDIENCE)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 60)
      .sign(secret);

    const payload = await verifyMobileAccessToken(expiredToken, "req-exp");
    assert.equal(payload, null);

    const ctx = await getRequestContext(
      makeMockReq({ headers: { Authorization: `Bearer ${expiredToken}` } }),
    );
    assert.equal(ctx.session, null);
  });

  it("keeps existing web session cookie authentication compatible", async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET);
    const webSessionToken = await new SignJWT({
      userId: "22222222-2222-4222-8222-222222222222",
      name: "Admin User",
      role: "ADMIN",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("7d")
      .sign(secret);

    const decrypted = await decrypt(webSessionToken, "req-web");
    assert.equal(decrypted.userId, "22222222-2222-4222-8222-222222222222");
    assert.equal(decrypted.role, "ADMIN");

    const ctx = await getRequestContext(
      makeMockReq({ cookies: { session: webSessionToken } }),
    );
    assert.equal(ctx.authMethod, "cookie");
    assert.equal(ctx.session?.userId, "22222222-2222-4222-8222-222222222222");
    assert.equal(ctx.session?.role, "ADMIN");
  });

  it("restricts mobile auth strictly to OUTSIDE_SALES role", () => {
    assert.equal(isAuthorizedMobileRole("OUTSIDE_SALES"), true);
    assert.equal(isAuthorizedMobileRole("SALES"), false);
    assert.equal(isAuthorizedMobileRole("ADMIN"), false);
    assert.equal(isAuthorizedMobileRole("MANAGER"), false);
    assert.equal(isAuthorizedMobileRole("STUDENT"), false);
  });

  it("generates high-entropy refresh tokens and deterministic SHA-256 hashes", () => {
    const t1 = generateRawRefreshToken();
    const t2 = generateRawRefreshToken();
    assert.notEqual(t1, t2);
    assert.ok(t1.length >= 48);

    const h1 = hashRefreshToken(t1);
    const h1Again = hashRefreshToken(t1);
    assert.equal(h1, h1Again);
    assert.equal(h1.length, 64);
    assert.notEqual(h1, t1);
  });

  it("validates login/refresh/logout payloads and strips sensitive user fields", () => {
    assert.equal(
      mobileLoginSchema.safeParse({
        email: "emp@skillyards.in",
        password: "secret",
      }).success,
      true,
    );
    assert.equal(
      mobileLoginSchema.safeParse({ email: "bad-email", password: "" }).success,
      false,
    );
    assert.equal(
      mobileRefreshSchema.safeParse({ refreshToken: "short" }).success,
      false,
    );
    assert.equal(
      mobileLogoutSchema.safeParse({ refreshToken: "a".repeat(30) }).success,
      true,
    );

    const safe = sanitizeUser({
      id: "u1",
      name: "Ravi",
      email: "ravi@skillyards.in",
      role: "OUTSIDE_SALES",
      team: "outside_sales",
      password: "$2b$10$hashedpassword",
      resetToken: "secret-reset",
    });
    assert.equal(safe.password, undefined);
    assert.equal(safe.resetToken, undefined);
    assert.equal(safe.role, "OUTSIDE_SALES");
  });

  it("returns standardized API success/error envelopes", async () => {
    const okRes = apiSuccess("Done", { ok: true }, 201);
    assert.equal(okRes.status, 201);
    assert.deepEqual(await okRes.json(), {
      success: true,
      message: "Done",
      data: { ok: true },
    });

    const errRes = apiError("Unauthorized", "UNAUTHORIZED", 401);
    assert.equal(errRes.status, 401);
    assert.deepEqual(await errRes.json(), {
      success: false,
      message: "Unauthorized",
      error: { code: "UNAUTHORIZED" },
    });
  });
});

describe("Employee Device Registration", () => {
  it("validates device registration input and serializes safely", () => {
    const valid = registerDeviceSchema.safeParse({
      deviceIdentifier: "android-vivo-1806-uuid",
      deviceName: "Vivo 1806",
      platform: "android",
      osVersion: "14",
      appVersion: "1.0.0",
    });
    assert.equal(valid.success, true);

    const invalid = registerDeviceSchema.safeParse({
      deviceIdentifier: "x",
      platform: "windows",
    });
    assert.equal(invalid.success, false);

    const serialized = serializeDevice({
      id: "d1",
      userId: "u1",
      deviceIdentifier: "dev-123",
      deviceName: "Pixel 8",
      platform: "android",
      osVersion: "15",
      appVersion: "1.0.0",
      isActive: true,
      registeredAt: "2026-12-31T00:00:00Z",
      lastActiveAt: "2026-12-31T00:00:00Z",
      revokedAt: null,
    });
    assert.equal(serialized.userId, undefined);
    assert.equal(serialized.deviceIdentifier, "dev-123");
    assert.equal(serialized.isActive, true);
  });
});

describe("Field Sales Drizzle Schema & Migration Verification", () => {
  it("defines all 6 required tables with expected foreign keys, unique constraints, and indexes", () => {
    const tables = [
      { table: employeeTrackingDevices, name: "employee_tracking_devices", minIndexes: 2, minFks: 1 },
      { table: employeeTrackingSessions, name: "employee_tracking_sessions", minIndexes: 2, minFks: 2 },
      { table: employeeLocationHistory, name: "employee_location_history", minIndexes: 2, minFks: 3 },
      { table: institutions, name: "institutions", minIndexes: 2, minFks: 1 },
      { table: employeeVisits, name: "employee_visits", minIndexes: 3, minFks: 3 },
      { table: mobileRefreshTokens, name: "mobile_refresh_tokens", minIndexes: 2, minFks: 2 },
    ];

    for (const item of tables) {
      const cfg = getTableConfig(item.table);
      assert.equal(cfg.name, item.name);
      assert.ok(
        cfg.indexes.length >= item.minIndexes,
        `${item.name} expected >= ${item.minIndexes} indexes, got ${cfg.indexes.length}`,
      );
      assert.ok(
        cfg.foreignKeys.length >= item.minFks,
        `${item.name} expected >= ${item.minFks} FKs, got ${cfg.foreignKeys.length}`,
      );
    }

    const devicesCfg = getTableConfig(employeeTrackingDevices);
    const uniqueIdx = devicesCfg.indexes.find((idx) => idx.config.unique);
    assert.ok(uniqueIdx, "employee_tracking_devices must have unique index on (user_id, device_identifier)");
  });

  it("has additive-only migration SQL 0027 and matching journal entry", () => {
    const migPath = path.resolve(
      process.cwd(),
      "../../packages/db/migrations/0027_field_sales_foundation.sql",
    );
    const sql = fs.readFileSync(migPath, "utf8");

    for (const tbl of [
      "employee_tracking_devices",
      "employee_tracking_sessions",
      "employee_location_history",
      "institutions",
      "employee_visits",
      "mobile_refresh_tokens",
    ]) {
      assert.ok(
        sql.includes(`CREATE TABLE IF NOT EXISTS "${tbl}"`),
        `Migration missing CREATE TABLE IF NOT EXISTS "${tbl}"`,
      );
    }
    assert.equal(/\bDROP\s+TABLE\b/i.test(sql), false);

    const journalPath = path.resolve(
      process.cwd(),
      "../../packages/db/migrations/meta/_journal.json",
    );
    const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
    const last = journal.entries[journal.entries.length - 1];
    assert.equal(last.idx, 27);
    assert.equal(last.tag, "0027_field_sales_foundation");
  });
});
