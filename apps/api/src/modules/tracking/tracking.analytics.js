import { haversineMeters } from "./tracking.schema.js";

/**
 * Cluster consecutive GPS points within `radiusMeters` for at least
 * `minDurationMinutes` to detect stationary stops / idle periods.
 * Also returns total movingMinutes and idleMinutes across the point sequence.
 */
export function detectRouteStops(
  points = [],
  { radiusMeters = 50, minDurationMinutes = 10 } = {},
) {
  if (!Array.isArray(points) || points.length === 0) {
    return { stops: [], idleMinutes: 0, movingMinutes: 0 };
  }

  const sorted = [...points]
    .filter(
      (p) =>
        typeof p.latitude === "number" &&
        typeof p.longitude === "number" &&
        p.capturedAt,
    )
    .sort(
      (a, b) =>
        new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime(),
    );

  if (sorted.length === 0) {
    return { stops: [], idleMinutes: 0, movingMinutes: 0 };
  }

  const stops = [];
  let cluster = [sorted[0]];
  let anchor = sorted[0];

  const flushCluster = () => {
    if (cluster.length < 2) return;
    const startMs = new Date(cluster[0].capturedAt).getTime();
    const endMs = new Date(cluster[cluster.length - 1].capturedAt).getTime();
    const durationMinutes = Math.round((endMs - startMs) / 60000);

    if (durationMinutes >= minDurationMinutes) {
      const avgLat =
        cluster.reduce((sum, p) => sum + p.latitude, 0) / cluster.length;
      const avgLng =
        cluster.reduce((sum, p) => sum + p.longitude, 0) / cluster.length;
      stops.push({
        latitude: Number(avgLat.toFixed(6)),
        longitude: Number(avgLng.toFixed(6)),
        startedAt: new Date(startMs).toISOString(),
        endedAt: new Date(endMs).toISOString(),
        durationMinutes,
        pointCount: cluster.length,
        placeName: null,
      });
    }
  };

  for (let i = 1; i < sorted.length; i++) {
    const pt = sorted[i];
    const dist = haversineMeters(
      anchor.latitude,
      anchor.longitude,
      pt.latitude,
      pt.longitude,
    );
    if (dist <= radiusMeters) {
      cluster.push(pt);
    } else {
      flushCluster();
      cluster = [pt];
      anchor = pt;
    }
  }
  flushCluster();

  const totalSpanMinutes = Math.max(
    0,
    Math.round(
      (new Date(sorted[sorted.length - 1].capturedAt).getTime() -
        new Date(sorted[0].capturedAt).getTime()) /
        60000,
    ),
  );
  const idleMinutes = stops.reduce((sum, s) => sum + s.durationMinutes, 0);
  const movingMinutes = Math.max(0, totalSpanMinutes - idleMinutes);

  return { stops, idleMinutes, movingMinutes };
}

/**
 * Compare employee check-in GPS coordinates against the target institution's
 * coordinates to classify the visit as VERIFIED, MISMATCH, or UNVERIFIED.
 */
export function computeVisitGeofence(
  visit,
  { verifiedRadiusMeters = 150 } = {},
) {
  const hasCheckIn =
    typeof visit?.checkInLatitude === "number" &&
    typeof visit?.checkInLongitude === "number";
  const hasInst =
    typeof visit?.institutionLatitude === "number" &&
    typeof visit?.institutionLongitude === "number";

  if (!hasCheckIn || !hasInst) {
    return {
      distanceMeters: null,
      verificationStatus: "UNVERIFIED",
    };
  }

  const distanceMeters = Math.round(
    haversineMeters(
      visit.checkInLatitude,
      visit.checkInLongitude,
      visit.institutionLatitude,
      visit.institutionLongitude,
    ),
  );

  return {
    distanceMeters,
    verificationStatus:
      distanceMeters <= verifiedRadiusMeters ? "VERIFIED" : "MISMATCH",
  };
}
