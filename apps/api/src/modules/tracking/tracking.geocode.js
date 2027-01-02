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

async function fetchNominatimAndCache(lat, lng, key) {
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
      const redis = getRedisClient();
      if (redis) {
        await redis.set(`tracking:geo:rev:${key}`, label, { ex: GEO_TTL_SECONDS });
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
 * Reverse geocode a (lat, lng) coordinate using Redis-cached Nominatim lookups.
 */
export async function reverseGeocode(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  const key = gridKey(lat, lng);

  if (memoryGeoCache.has(key)) {
    return memoryGeoCache.get(key);
  }

  try {
    const redis = getRedisClient();
    if (redis) {
      const cached = await redis.get(`tracking:geo:rev:${key}`);
      if (cached) {
        memoryGeoCache.set(key, cached);
        return cached;
      }
    }
  } catch {
    // Non-fatal cache miss
  }

  return fetchNominatimAndCache(lat, lng, key);
}

/**
 * Reverse-geocode a list of { latitude, longitude } objects using a single
 * Redis mget round-trip for cached grid cells, plus a cap on uncached upstream lookups.
 */
export async function reverseGeocodeBatch(coords = [], maxUncached = 5) {
  const results = new Map();
  const pendingKeys = new Map();

  for (const c of coords) {
    if (typeof c?.latitude !== "number" || typeof c?.longitude !== "number") {
      continue;
    }
    const k = gridKey(c.latitude, c.longitude);
    if (memoryGeoCache.has(k)) {
      results.set(k, memoryGeoCache.get(k));
    } else if (!pendingKeys.has(k)) {
      pendingKeys.set(k, { lat: c.latitude, lng: c.longitude });
    }
  }

  if (pendingKeys.size > 0) {
    const keys = [...pendingKeys.keys()];
    try {
      const redis = getRedisClient();
      if (redis && typeof redis.mget === "function") {
        const values = await redis.mget(...keys.map((k) => `tracking:geo:rev:${k}`));
        keys.forEach((k, idx) => {
          const val = values?.[idx];
          if (val) {
            memoryGeoCache.set(k, val);
            results.set(k, val);
            pendingKeys.delete(k);
          }
        });
      }
    } catch {
      // Non-fatal mget fallback
    }
  }

  if (pendingKeys.size > 0) {
    const toFetch = [...pendingKeys.entries()].slice(0, maxUncached);
    await Promise.all(
      toFetch.map(async ([k, { lat, lng }]) => {
        const label = await fetchNominatimAndCache(lat, lng, k);
        if (label) results.set(k, label);
      }),
    );
  }

  return {
    getPlace(lat, lng) {
      if (typeof lat !== "number" || typeof lng !== "number") return null;
      return results.get(gridKey(lat, lng)) || null;
    },
  };
}
