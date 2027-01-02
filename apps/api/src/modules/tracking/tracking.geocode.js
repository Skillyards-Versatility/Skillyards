import { getRedisClient } from "../../lib/rateLimiter.js";

const GEO_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days
const memoryGeoCache = new Map();

function gridKey(lat, lng) {
  return `${Number(lat).toFixed(3)},${Number(lng).toFixed(3)}`;
}

function formatNominatimAddress(data) {
  if (!data) return null;
  const a = data.address || {};
  const parts = [
    a.road || a.pedestrian || a.neighbourhood || a.suburb || a.village,
    a.suburb && a.road ? a.suburb : null,
    a.city || a.town || a.state_district || a.county,
  ].filter(Boolean);

  const unique = [...new Set(parts)];
  if (unique.length > 0) {
    return unique.slice(0, 3).join(", ");
  }
  if (data.display_name) {
    return data.display_name.split(",").slice(0, 3).join(",").trim();
  }
  return null;
}

/**
 * Reverse geocode a (lat, lng) coordinate using Redis-cached Nominatim lookups.
 * Falls back gracefully to null on timeout/error so tracking APIs never fail.
 */
export async function reverseGeocode(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  const key = gridKey(lat, lng);

  if (memoryGeoCache.has(key)) {
    return memoryGeoCache.get(key);
  }

  const redisKey = `tracking:geo:rev:${key}`;
  try {
    const redis = await getRedisClient();
    if (redis) {
      const cached = await redis.get(redisKey);
      if (cached) {
        memoryGeoCache.set(key, cached);
        return cached;
      }
    }
  } catch {
    // Non-fatal cache miss
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`;
    const res = await fetch(url, {
      headers: {
        "User-Agent": "SkillyardsFieldOps/1.0 (ops@skillyards.in)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const label = formatNominatimAddress(json);
    if (!label) return null;

    memoryGeoCache.set(key, label);
    try {
      const redis = await getRedisClient();
      if (redis) {
        await redis.set(redisKey, label, { ex: GEO_TTL_SECONDS });
      }
    } catch {
      // Non-fatal cache write
    }
    return label;
  } catch {
    return null;
  }
}

/**
 * Reverse-geocode a list of { latitude, longitude } objects with grid deduplication
 * and a cap on uncached upstream lookups per request.
 */
export async function reverseGeocodeBatch(coords = [], maxUncached = 5) {
  const results = new Map();
  const pendingKeys = new Map();

  for (const c of coords) {
    if (typeof c?.latitude !== "number" || typeof c?.longitude !== "number") {
      continue;
    }
    const k = gridKey(c.latitude, c.longitude);
    if (!pendingKeys.has(k)) {
      pendingKeys.set(k, { lat: c.latitude, lng: c.longitude });
    }
  }

  let uncachedCount = 0;
  const entries = [...pendingKeys.entries()];
  await Promise.all(
    entries.map(async ([k, { lat, lng }]) => {
      if (memoryGeoCache.has(k)) {
        results.set(k, memoryGeoCache.get(k));
        return;
      }
      if (uncachedCount >= maxUncached) return;
      uncachedCount += 1;
      const label = await reverseGeocode(lat, lng);
      if (label) results.set(k, label);
    }),
  );

  return {
    getPlace(lat, lng) {
      if (typeof lat !== "number" || typeof lng !== "number") return null;
      return results.get(gridKey(lat, lng)) || null;
    },
  };
}
