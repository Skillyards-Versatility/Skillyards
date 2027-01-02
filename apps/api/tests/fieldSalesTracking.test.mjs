import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  batchLocationsSchema,
  canAccessTrackingAdmin,
  canAccessTrackingEmployee,
  checkInSchema,
  checkOutSchema,
  computeRouteDistanceKm,
  createInstitutionSchema,
  haversineMeters,
} from "../src/modules/tracking/tracking.schema.js";
import {
  cacheActiveSession,
  clearLiveLocation,
  getAllLiveLocations,
  getCachedDailyActivity,
  getCachedSession,
  invalidateCachedSession,
  invalidateDailyActivity,
  setCachedDailyActivity,
  setLiveLocation,
  shouldUpdateDeviceHeartbeat,
} from "../src/modules/tracking/tracking.redis.js";
import {
  computeVisitGeofence,
  detectRouteStops,
} from "../src/modules/tracking/tracking.analytics.js";

describe("Field Sales Tracking Schemas & Distance", () => {
  it("enforces role boundaries for employee vs admin tracking", () => {
    assert.equal(canAccessTrackingEmployee("OUTSIDE_SALES"), true);
    assert.equal(canAccessTrackingEmployee("SALES"), false);
    assert.equal(canAccessTrackingAdmin("ADMIN"), true);
    assert.equal(canAccessTrackingAdmin("MANAGER"), true);
    assert.equal(canAccessTrackingAdmin("OUTSIDE_SALES"), false);
  });

  it("validates location batches (1..100 points) with mobile locations[] or points[]", () => {
    const validMobile = batchLocationsSchema.safeParse({
      locations: [
        {
          idempotencyKey: "11111111-1111-4111-8111-111111111111",
          sessionId: "22222222-2222-4222-8222-222222222222",
          latitude: 28.6139,
          longitude: 77.209,
          accuracy: 12.5,
          altitude: 216.0,
          speed: 1.2,
          heading: 180.0,
          capturedAt: "2026-12-31T07:00:00.000Z",
        },
      ],
    });
    assert.equal(validMobile.success, true);

    const validLegacy = batchLocationsSchema.safeParse({
      sessionId: "11111111-1111-4111-8111-111111111111",
      points: [
        {
          latitude: 27.1767,
          longitude: 78.0081,
          accuracy: 12,
          capturedAt: "2026-12-31T08:00:00.000Z",
        },
      ],
    });
    assert.equal(validLegacy.success, true);

    const tooMany = batchLocationsSchema.safeParse({
      sessionId: "11111111-1111-4111-8111-111111111111",
      points: Array.from({ length: 101 }, () => ({
        latitude: 27.17,
        longitude: 78.0,
        capturedAt: "2026-12-31T08:00:00.000Z",
      })),
    });
    assert.equal(tooMany.success, false);

    const badLat = batchLocationsSchema.safeParse({
      sessionId: "11111111-1111-4111-8111-111111111111",
      points: [{ latitude: 95, longitude: 78, capturedAt: "2026-12-31T08:00:00.000Z" }],
    });
    assert.equal(badLat.success, false);
  });

  it("validates institutions and visit check-in/out schemas", () => {
    assert.equal(
      createInstitutionSchema.safeParse({ name: "St. John's College" }).success,
      true,
    );
    assert.equal(
      checkInSchema.safeParse({
        institutionId: "22222222-2222-4222-8222-222222222222",
        latitude: 27.18,
        longitude: 78.01,
      }).success,
      true,
    );
    assert.equal(
      checkOutSchema.safeParse({
        visitId: "33333333-3333-4333-8333-333333333333",
        notes: "Met principal",
      }).success,
      true,
    );
  });

  it("computes Haversine route distance accurately", () => {
    const meters = haversineMeters(27.1767, 78.0081, 27.1857, 78.0081);
    assert.ok(meters > 950 && meters < 1050, `Expected ~1000m, got ${meters}`);

    const km = computeRouteDistanceKm([
      { latitude: 27.1767, longitude: 78.0081 },
      { latitude: 27.1857, longitude: 78.0081 },
    ]);
    assert.ok(km >= 0.95 && km <= 1.05, `Expected ~1.0 km, got ${km}`);
  });
});

describe("Redis / In-Memory Live Location Cache", () => {
  it("stores, reads, and clears live employee coordinates", async () => {
    const uid = "44444444-4444-4444-8444-444444444444";
    await setLiveLocation(uid, {
      name: "Kunal",
      latitude: 27.1767,
      longitude: 78.0081,
      capturedAt: new Date().toISOString(),
    });

    const list = await getAllLiveLocations();
    const found = list.find((l) => l.userId === uid);
    assert.ok(found);
    assert.equal(found.name, "Kunal");

    await clearLiveLocation(uid);
    const after = await getAllLiveLocations();
    assert.equal(after.find((l) => l.userId === uid), undefined);
  });

  it("caches active sessions, throttles device heartbeats, and caches daily activity", async () => {
    const sid = "55555555-5555-4555-8555-555555555555";
    await cacheActiveSession(sid, { id: sid, status: "ACTIVE", userName: "Rep" });
    const cached = await getCachedSession(sid);
    assert.equal(cached?.status, "ACTIVE");
    await invalidateCachedSession(sid);
    assert.equal(await getCachedSession(sid), null);

    const devId = "66666666-6666-4666-8666-666666666666";
    assert.equal(await shouldUpdateDeviceHeartbeat(devId), true);
    assert.equal(await shouldUpdateDeviceHeartbeat(devId), false);

    const uid = "77777777-7777-4777-8777-777777777777";
    await setCachedDailyActivity(uid, "2026-12-31", { visitsCount: 3 });
    assert.equal((await getCachedDailyActivity(uid, "2026-12-31"))?.visitsCount, 3);
    await invalidateDailyActivity(uid, "2026-12-31");
    assert.equal(await getCachedDailyActivity(uid, "2026-12-31"), null);
  });
});

describe("Field Sales Analytics (Stops & Geofence)", () => {
  it("detects stationary stops >= 10 minutes within 50m and computes idle/moving split", () => {
    const t0 = new Date("2027-01-01T10:00:00.000Z").getTime();
    const points = [
      { latitude: 27.1767, longitude: 78.0081, capturedAt: new Date(t0).toISOString() },
      { latitude: 27.17675, longitude: 78.00812, capturedAt: new Date(t0 + 6 * 60000).toISOString() },
      { latitude: 27.17672, longitude: 78.00815, capturedAt: new Date(t0 + 15 * 60000).toISOString() },
      { latitude: 27.185, longitude: 78.015, capturedAt: new Date(t0 + 25 * 60000).toISOString() },
    ];
    const res = detectRouteStops(points, { radiusMeters: 50, minDurationMinutes: 10 });
    assert.equal(res.stops.length, 1);
    assert.equal(res.stops[0].durationMinutes, 15);
    assert.equal(res.idleMinutes, 15);
    assert.equal(res.movingMinutes, 10);
  });

  it("classifies visit geofence as VERIFIED, MISMATCH, or UNVERIFIED", () => {
    const verified = computeVisitGeofence({
      checkInLatitude: 27.1767,
      checkInLongitude: 78.0081,
      institutionLatitude: 27.1769,
      institutionLongitude: 78.0082,
    });
    assert.equal(verified.verificationStatus, "VERIFIED");
    assert.ok(verified.distanceMeters < 50);

    const mismatch = computeVisitGeofence({
      checkInLatitude: 27.1767,
      checkInLongitude: 78.0081,
      institutionLatitude: 27.19,
      institutionLongitude: 78.02,
    });
    assert.equal(mismatch.verificationStatus, "MISMATCH");
    assert.ok(mismatch.distanceMeters > 1000);

    const unverified = computeVisitGeofence({
      checkInLatitude: 27.1767,
      checkInLongitude: 78.0081,
      institutionLatitude: null,
      institutionLongitude: null,
    });
    assert.equal(unverified.verificationStatus, "UNVERIFIED");
    assert.equal(unverified.distanceMeters, null);
  });
});
