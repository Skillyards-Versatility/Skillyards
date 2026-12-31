import { getRedisClient } from "../../lib/rateLimiter.js";

const LIVE_HASH_KEY = "field_sales:live_locations";
const LIVE_TTL_MS = 15 * 60 * 1000; // 15 minutes stale cutoff

const memLiveMap = global.__fieldSalesLiveMap || new Map();
if (process.env.NODE_ENV !== "production") {
  global.__fieldSalesLiveMap = memLiveMap;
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
