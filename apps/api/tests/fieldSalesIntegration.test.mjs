import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";

process.env.JWT_SECRET = "web-session-secret-key-32-chars-minimum";
process.env.MOBILE_JWT_SECRET = "isolated-mobile-secret-key-32-chars-min";

import * as dbModule from "@repo/db";
import { POST as loginPOST } from "@/app/api/v1/auth/login/route.js";
import { POST as refreshPOST } from "@/app/api/v1/auth/refresh/route.js";
import { POST as logoutPOST } from "@/app/api/v1/auth/logout/route.js";
import { GET as meGET } from "@/app/api/v1/auth/me/route.js";
import { POST as registerDevicePOST } from "@/app/api/v1/devices/register/route.js";
import { GET as listDevicesGET } from "@/app/api/v1/devices/route.js";
import { DELETE as revokeDeviceDELETE } from "@/app/api/v1/devices/[id]/route.js";
import { getRequestContext } from "@/lib/auth.js";
import { corsHeaders } from "@/utils/cors.js";

// Lightweight in-memory Drizzle query/tx stub for isolated HTTP handler testing
function createInMemoryDb() {
  const store = {
    users: [],
    employee_tracking_devices: [],
    mobile_refresh_tokens: [],
  };

  function getTableName(table) {
    return table?.[Symbol.for("drizzle:Name")] || table?._?.name;
  }

  function extractConds(expr) {
    if (!expr) return [];
    const chunks = expr.queryChunks || [];
    const conds = [];
    // Simple recursive extraction for eq / and / isNull
    const sqlStr = [];
    function walk(node) {
      if (!node) return;
      if (Array.isArray(node.queryChunks)) {
        for (const c of node.queryChunks) walk(c);
      } else if (node?.name && node?.table) {
        sqlStr.push({ type: "col", name: node.name });
      } else if (node?.value !== undefined) {
        if (Array.isArray(node.value)) {
          sqlStr.push({ type: "str", val: node.value.join("") });
        } else {
          sqlStr.push({ type: "param", val: node.value });
        }
      }
    }
    walk(expr);
    for (let i = 0; i < sqlStr.length; i++) {
      if (sqlStr[i].type === "col") {
        const col = sqlStr[i].name;
        const next1 = sqlStr[i + 1];
        const next2 = sqlStr[i + 2];
        if (next1?.type === "str" && next1.val.includes("is null")) {
          conds.push({ col, op: "isNull" });
        } else if (
          next1?.type === "str" &&
          next1.val.includes("=") &&
          next2?.type === "param"
        ) {
          conds.push({ col, op: "eq", val: next2.val });
        }
      }
    }
    return conds;
  }

  function toCamel(colName) {
    return colName.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
  }

  function matches(row, expr) {
    const conds = extractConds(expr);
    return conds.every((c) => {
      const key = toCamel(c.col);
      const val = row[key] !== undefined ? row[key] : row[c.col];
      if (c.op === "isNull") return val === null || val === undefined;
      if (c.op === "eq") return val === c.val;
      return true;
    });
  }

  const api = {
    store,
    select(fields) {
      let tblName = null;
      let whereExpr = null;
      let max = Infinity;
      const chain = {
        from(t) {
          tblName = getTableName(t);
          return chain;
        },
        where(w) {
          whereExpr = w;
          return chain;
        },
        orderBy() {
          return chain;
        },
        limit(n) {
          max = n;
          return chain;
        },
        then(resolve) {
          const rows = (store[tblName] || [])
            .filter((r) => matches(r, whereExpr))
            .slice(0, max)
            .map((r) => {
              if (!fields) return { ...r };
              const out = {};
              for (const k of Object.keys(fields)) out[k] = r[k];
              return out;
            });
          resolve(rows);
        },
      };
      return chain;
    },
    insert(t) {
      const tblName = getTableName(t);
      return {
        values(vals) {
          const row = {
            id: randomUUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            revokedAt: null,
            lastUsedAt: null,
            replacedByTokenId: null,
            ...vals,
          };
          store[tblName].push(row);
          return {
            returning() {
              return Promise.resolve([{ ...row }]);
            },
            then(resolve) {
              resolve([{ ...row }]);
            },
          };
        },
      };
    },
    update(t) {
      const tblName = getTableName(t);
      let setVals = {};
      let whereExpr = null;
      const chain = {
        set(v) {
          setVals = v;
          return chain;
        },
        where(w) {
          whereExpr = w;
          return chain;
        },
        returning() {
          const updated = [];
          for (const row of store[tblName] || []) {
            if (matches(row, whereExpr)) {
              Object.assign(row, setVals);
              updated.push({ ...row });
            }
          }
          return Promise.resolve(updated);
        },
        then(resolve) {
          chain.returning().then(resolve);
        },
      };
      return chain;
    },
    async transaction(fn) {
      return fn(api);
    },
  };
  return api;
}

function makeHttpReq(method, url, { body, headers = {}, cookies = {} } = {}) {
  const lowerHeaders = Object.fromEntries(
    Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
  );
  return {
    method,
    url,
    headers: {
      get: (name) => lowerHeaders[name.toLowerCase()] ?? null,
    },
    cookies: {
      get: (name) =>
        cookies[name] !== undefined ? { value: cookies[name] } : undefined,
    },
    json: async () => body,
  };
}

const memDb = createInMemoryDb();
Object.assign(dbModule.db, {
  select: memDb.select.bind(memDb),
  insert: memDb.insert.bind(memDb),
  update: memDb.update.bind(memDb),
  transaction: memDb.transaction.bind(memDb),
});

describe("HTTP Integration: Field Sales Auth & Devices", () => {
  const emp1Id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const emp2Id = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  const salesId = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
  let passwordHash;

  beforeEach(async () => {
    memDb.store.users.length = 0;
    memDb.store.employee_tracking_devices.length = 0;
    memDb.store.mobile_refresh_tokens.length = 0;
    passwordHash = await bcrypt.hash("Pass@1234", 4);
    memDb.store.users.push(
      {
        id: emp1Id,
        name: "Field One",
        email: "field1@skillyards.in",
        password: passwordHash,
        role: "OUTSIDE_SALES",
        team: "outside_sales",
        phone: "9999999991",
      },
      {
        id: emp2Id,
        name: "Field Two",
        email: "field2@skillyards.in",
        password: passwordHash,
        role: "OUTSIDE_SALES",
        team: "outside_sales",
        phone: "9999999992",
      },
      {
        id: salesId,
        name: "Inside Sales",
        email: "sales@skillyards.in",
        password: passwordHash,
        role: "SALES",
        team: "sales",
        phone: "9999999993",
      },
    );
  });

  it("logs in OUTSIDE_SALES, blocks SALES role, and fetches /me with Bearer token", async () => {
    // Unauthorized role
    const badRoleRes = await loginPOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/login", {
        body: { email: "sales@skillyards.in", password: "Pass@1234" },
      }),
    );
    assert.equal(badRoleRes.status, 403);

    // Valid OUTSIDE_SALES login
    const loginRes = await loginPOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/login", {
        body: { email: "field1@skillyards.in", password: "Pass@1234" },
      }),
    );
    assert.equal(loginRes.status, 200);
    const loginJson = await loginRes.json();
    assert.equal(loginJson.success, true);
    assert.ok(loginJson.data.accessToken);
    assert.ok(loginJson.data.refreshToken);
    assert.equal(loginJson.data.user.password, undefined);

    // /me with Bearer
    const meRes = await meGET(
      makeHttpReq("GET", "https://api.skillyards.in/api/v1/auth/me", {
        headers: { Authorization: `Bearer ${loginJson.data.accessToken}` },
      }),
    );
    assert.equal(meRes.status, 200);
    const meJson = await meRes.json();
    assert.equal(meJson.data.user.email, "field1@skillyards.in");
  });

  it("does NOT fall back to cookie when an invalid Bearer token is supplied", async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET);
    const validCookie = await new SignJWT({
      userId: emp1Id,
      name: "Field One",
      role: "OUTSIDE_SALES",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("7d")
      .sign(secret);

    const ctx = await getRequestContext({
      headers: { get: (k) => (k.toLowerCase() === "authorization" ? "Bearer invalid.jwt.token" : null) },
      cookies: { get: (k) => (k === "session" ? { value: validCookie } : undefined) },
    });
    assert.equal(ctx.authMethod, "bearer");
    assert.equal(ctx.session, null);
  });

  it("rotates refresh tokens atomically and blocks concurrent refresh & replay", async () => {
    const loginRes = await loginPOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/login", {
        body: { email: "field1@skillyards.in", password: "Pass@1234" },
      }),
    );
    const { refreshToken } = (await loginRes.json()).data;

    // Simultaneous concurrent refresh with same token: only ONE may succeed
    const [r1, r2] = await Promise.all([
      refreshPOST(
        makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/refresh", {
          body: { refreshToken },
        }),
      ),
      refreshPOST(
        makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/refresh", {
          body: { refreshToken },
        }),
      ),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 401]);

    // Replay of already-rotated token revokes all tokens for user
    const replayRes = await refreshPOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/refresh", {
        body: { refreshToken },
      }),
    );
    assert.equal(replayRes.status, 401);
    const replayJson = await replayRes.json();
    assert.equal(replayJson.error.code, "REFRESH_TOKEN_REUSED");

    // Even the newly issued token from the winning concurrent call is now revoked
    const winnerBody = r1.status === 200 ? await r1.json() : await r2.json();
    const afterReplayRes = await refreshPOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/refresh", {
        body: { refreshToken: winnerBody.data.refreshToken },
      }),
    );
    assert.equal(afterReplayRes.status, 401);
  });

  it("revokes refresh token on logout and rejects subsequent refresh", async () => {
    const loginRes = await loginPOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/login", {
        body: { email: "field1@skillyards.in", password: "Pass@1234" },
      }),
    );
    const { accessToken, refreshToken } = (await loginRes.json()).data;

    const logoutRes = await logoutPOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/logout", {
        headers: { Authorization: `Bearer ${accessToken}` },
        body: { refreshToken },
      }),
    );
    assert.equal(logoutRes.status, 200);

    const refreshAfterLogout = await refreshPOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/refresh", {
        body: { refreshToken },
      }),
    );
    assert.equal(refreshAfterLogout.status, 401);
  });

  it("enforces device idempotency, cross-employee isolation, and blocks refresh after device revocation", async () => {
    const l1 = await (
      await loginPOST(
        makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/login", {
          body: { email: "field1@skillyards.in", password: "Pass@1234" },
        }),
      )
    ).json();
    const l2 = await (
      await loginPOST(
        makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/login", {
          body: { email: "field2@skillyards.in", password: "Pass@1234" },
        }),
      )
    ).json();

    // Register device for emp1
    const reg1 = await registerDevicePOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/devices/register", {
        headers: { Authorization: `Bearer ${l1.data.accessToken}` },
        body: {
          deviceIdentifier: "vivo-hw-001",
          deviceName: "Vivo 1806",
          platform: "android",
          osVersion: "14",
          appVersion: "1.0.0",
        },
      }),
    );
    assert.equal(reg1.status, 201);
    const devId = (await reg1.json()).data.device.id;

    // Repeated registration is idempotent (updates existing)
    const regAgain = await registerDevicePOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/devices/register", {
        headers: { Authorization: `Bearer ${l1.data.accessToken}` },
        body: {
          deviceIdentifier: "vivo-hw-001",
          deviceName: "Vivo 1806 Updated",
          platform: "android",
          osVersion: "14",
          appVersion: "1.0.1",
        },
      }),
    );
    assert.equal(regAgain.status, 200);
    assert.equal((await regAgain.json()).data.device.id, devId);

    // emp2 cannot list or delete emp1's device
    const listEmp2 = await (
      await listDevicesGET(
        makeHttpReq("GET", "https://api.skillyards.in/api/v1/devices", {
          headers: { Authorization: `Bearer ${l2.data.accessToken}` },
        }),
      )
    ).json();
    assert.equal(listEmp2.data.devices.length, 0);

    const crossDelete = await revokeDeviceDELETE(
      makeHttpReq(
        "DELETE",
        `https://api.skillyards.in/api/v1/devices/${devId}`,
        { headers: { Authorization: `Bearer ${l2.data.accessToken}` } },
      ),
      { params: Promise.resolve({ id: devId }) },
    );
    assert.equal(crossDelete.status, 404);

    // Login bound to device, then revoke device -> refresh must fail
    const boundLogin = await (
      await loginPOST(
        makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/login", {
          body: {
            email: "field1@skillyards.in",
            password: "Pass@1234",
            deviceId: devId,
          },
        }),
      )
    ).json();

    const revokeOwn = await revokeDeviceDELETE(
      makeHttpReq(
        "DELETE",
        `https://api.skillyards.in/api/v1/devices/${devId}`,
        { headers: { Authorization: `Bearer ${l1.data.accessToken}` } },
      ),
      { params: Promise.resolve({ id: devId }) },
    );
    assert.equal(revokeOwn.status, 200);

    const refreshRevokedDev = await refreshPOST(
      makeHttpReq("POST", "https://api.skillyards.in/api/v1/auth/refresh", {
        body: { refreshToken: boundLogin.data.refreshToken },
      }),
    );
    assert.equal(refreshRevokedDev.status, 401);
  });

  it("preserves web cookie auth and CORS preflight behavior", async () => {
    const secret = new TextEncoder().encode(process.env.JWT_SECRET);
    const adminCookie = await new SignJWT({
      userId: emp1Id,
      name: "Admin User",
      role: "ADMIN",
    })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("7d")
      .sign(secret);

    const ctx = await getRequestContext(
      makeHttpReq("GET", "https://api.skillyards.in/api/students", {
        cookies: { session: adminCookie },
      }),
    );
    assert.equal(ctx.authMethod, "cookie");
    assert.equal(ctx.session?.role, "ADMIN");

    const cors = corsHeaders({
      headers: { get: () => "https://admin.skillyards.in" },
    });
    assert.equal(cors["Access-Control-Allow-Origin"], "https://admin.skillyards.in");
    assert.ok(cors["Access-Control-Allow-Methods"].includes("PATCH"));
    assert.ok(cors["Access-Control-Allow-Headers"].includes("Authorization"));
  });
});
