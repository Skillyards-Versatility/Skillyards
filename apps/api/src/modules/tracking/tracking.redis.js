import { getRedisClient } from "../../lib/rateLimiter.js";

const LIVE_HASH_KEY = "field_sales:live_locations";
const LIVE_TTL_MS = 15 * 60 * 1000; // 15 minutes stale cutoff
const SESSION_TTL_SEC = 15 * 60; // 15 minutes
const DEVICE_HB_TTL_SEC = 15 * 60; // 15 minutes
const ACTIVITY_TTL_SEC = 45; // 45 seconds

const memLiveMap = global.__fieldSalesLiveMap || new Map();
const memSessionMap = global.__fieldSalesSessionMap || new Map();
const memDeviceHbMap = global.__fieldSalesDeviceHbMap || new Map();
const memActivityMap = global.__fieldSalesActivityMap || new Map();

if (process.env.NODE_ENV !== "production") {
  global.__fieldSalesLiveMap = memLiveMap;
  global.__fieldSalesSessionMap = memSessionMap;
  global.__fieldSalesDeviceHbMap = memDeviceHbMap;
  global.__fieldSalesActivityMap = memActivityMap;
}

export async function setLiveLocation(userId, payload) {
  const record = {
    ...payload,
    userId,
    updatedAt: new Date().toISOString(),
  };

  memLiveMap.set(userId, record);

  const redis = getRedisClient();
  if (!redis) return;

  try {
    await redis.hset(LIVE_HASH_KEY, { [userId]: JSON.stringify(record) });
  } catch (err) {
    console.warn("[TRACKING_REDIS] hset failed:", err.message);
  }
}

export async function clearLiveLocation(userId) {
  memLiveMap.delete(userId);

  const redis = getRedisClient();
  if (!redis) return;

  try {
    await redis.hdel(LIVE_HASH_KEY, userId);
  } catch (err) {
    console.warn("[TRACKING_REDIS] hdel failed:", err.message);
  }
}

export async function getAllLiveLocations() {
  const cutoff = Date.now() - LIVE_TTL_MS;
  const redis = getRedisClient();

  if (redis) {
    try {
      const rawMap = await redis.hgetall(LIVE_HASH_KEY);
      if (rawMap && typeof rawMap === "object") {
        const active = [];
        for (const [uid, raw] of Object.entries(rawMap)) {
          const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
          if (parsed?.updatedAt && new Date(parsed.updatedAt).getTime() >= cutoff) {
            active.push(parsed);
          } else {
            redis.hdel(LIVE_HASH_KEY, uid).catch(() => {});
          }
        }
        return active;
      }
    } catch (err) {
      console.warn("[TRACKING_REDIS] hgetall failed:", err.message);
    }
  }

  const active = [];
  for (const [uid, record] of memLiveMap.entries()) {
    if (record?.updatedAt && new Date(record.updatedAt).getTime() >= cutoff) {
      active.push(record);
    } else {
      memLiveMap.delete(uid);
    }
  }
  return active;
}

export async function cacheActiveSession(sessionId, data) {
  const entry = { ...data, cachedAt: Date.now() };
  memSessionMap.set(sessionId, {
    value: entry,
    expiresAt: Date.now() + SESSION_TTL_SEC * 1000,
  });

  const redis = getRedisClient();
  if (!redis) return;

  try {
    await redis.set(`field_sales:session:${sessionId}`, JSON.stringify(entry), {
      ex: SESSION_TTL_SEC,
    });
  } catch (err) {
    console.warn("[TRACKING_REDIS] cacheActiveSession failed:", err.message);
  }
}

export async function getCachedSession(sessionId) {
  const redis = getRedisClient();
  if (redis) {
    try {
      const raw = await redis.get(`field_sales:session:${sessionId}`);
      if (raw) {
        return typeof raw === "string" ? JSON.parse(raw) : raw;
      }
    } catch (err) {
      console.warn("[TRACKING_REDIS] getCachedSession failed:", err.message);
    }
  }

  const mem = memSessionMap.get(sessionId);
  if (mem && mem.expiresAt > Date.now()) {
    return mem.value;
  }
  memSessionMap.delete(sessionId);
  return null;
}

export async function invalidateCachedSession(sessionId) {
  if (!sessionId) return;
  memSessionMap.delete(sessionId);

  const redis = getRedisClient();
  if (!redis) return;

  try {
    await redis.del(`field_sales:session:${sessionId}`);
  } catch (err) {
    console.warn("[TRACKING_REDIS] invalidateCachedSession failed:", err.message);
  }
}

/**
 * Throttles DB device lastActiveAt updates to once every 15 minutes per device.
 */
export async function shouldUpdateDeviceHeartbeat(deviceId) {
  if (!deviceId) return false;
  const redis = getRedisClient();

  if (redis) {
    try {
      const res = await redis.set(`field_sales:dev_hb:${deviceId}`, "1", {
        ex: DEVICE_HB_TTL_SEC,
        nx: true,
      });
      return res === "OK";
    } catch (err) {
      console.warn("[TRACKING_REDIS] dev_hb failed:", err.message);
    }
  }

  const last = memDeviceHbMap.get(deviceId);
  const now = Date.now();
  if (last && now - last < DEVICE_HB_TTL_SEC * 1000) {
    return false;
  }
  memDeviceHbMap.set(deviceId, now);
  return true;
}

export async function getCachedDailyActivity(userId, date) {
  const key = `field_sales:activity:${userId}:${date}`;
  const redis = getRedisClient();
  if (redis) {
    try {
      const raw = await redis.get(key);
      if (raw) return typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch (err) {
      console.warn("[TRACKING_REDIS] getCachedDailyActivity failed:", err.message);
    }
  }

  const mem = memActivityMap.get(key);
  if (mem && mem.expiresAt > Date.now()) return mem.value;
  memActivityMap.delete(key);
  return null;
}

export async function setCachedDailyActivity(userId, date, data) {
  const key = `field_sales:activity:${userId}:${date}`;
  memActivityMap.set(key, {
    value: data,
    expiresAt: Date.now() + ACTIVITY_TTL_SEC * 1000,
  });

  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.set(key, JSON.stringify(data), { ex: ACTIVITY_TTL_SEC });
  } catch (err) {
    console.warn("[TRACKING_REDIS] setCachedDailyActivity failed:", err.message);
  }
}

export async function invalidateDailyActivity(userId, date) {
  const key = `field_sales:activity:${userId}:${date}`;
  memActivityMap.delete(key);

  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.del(key);
  } catch (err) {
    console.warn("[TRACKING_REDIS] invalidateDailyActivity failed:", err.message);
  }
}

const memAdminMap = global.__fieldSalesAdminMap || new Map();
if (!global.__fieldSalesAdminMap) global.__fieldSalesAdminMap = memAdminMap;

/**
 * Shared short-TTL JSON cache for heavy Admin Field Ops endpoints (live, reports, completed routes).
 */
export async function getCachedAdminJson(key) {
  const redis = getRedisClient();
  if (redis) {
    try {
      const raw = await redis.get(key);
      if (raw) return typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      // Fall through to in-memory cache
    }
  }
  const mem = memAdminMap.get(key);
  if (mem && mem.expiresAt > Date.now()) return mem.value;
  memAdminMap.delete(key);
  return null;
}

export async function setCachedAdminJson(key, data, ttlSec = 10) {
  memAdminMap.set(key, {
    value: data,
    expiresAt: Date.now() + ttlSec * 1000,
  });
  const redis = getRedisClient();
  if (!redis) return;
  try {
    await redis.set(key, JSON.stringify(data), { ex: ttlSec });
  } catch {
    // Non-fatal cache write
  }
}
