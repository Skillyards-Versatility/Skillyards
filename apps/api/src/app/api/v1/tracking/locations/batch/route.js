import { and, eq, inArray } from "drizzle-orm";
import {
  db,
  employeeLocationHistory,
  employeeTrackingDevices,
  employeeTrackingSessions,
  users,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { getIstDate } from "@/lib/ist";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  batchLocationsSchema,
  canAccessTrackingEmployee,
} from "@/modules/tracking/tracking.schema";
import {
  cacheActiveSession,
  getCachedSession,
  invalidateDailyActivity,
  setLiveLocation,
  shouldUpdateDeviceHeartbeat,
} from "@/modules/tracking/tracking.redis";

const MAX_ACCEPTABLE_ACCURACY_METERS = 150;

const LOCATION_BATCH_RATE_LIMIT = {
  prefix: "tracking-loc-batch",
  burst: { limit: 30, windowMs: 60000 },
  hourly: { limit: 400 },
  daily: { limit: 2000 },
};

async function postHandler(req, { ctx }) {
  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON payload", "INVALID_JSON", 400);
  }

  const parsed = batchLocationsSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid location batch payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const userId = ctx.session.userId;
  const rawPoints = parsed.data.locations || parsed.data.points || [];
  const defaultSessionId = parsed.data.sessionId;
  const deviceId = parsed.data.deviceId || null;

  const sessionIds = new Set();
  for (const pt of rawPoints) {
    const sid = pt.sessionId || defaultSessionId;
    if (!sid) {
      return apiError(
        "Each location point must include a valid sessionId",
        "VALIDATION_ERROR",
        400,
      );
    }
    sessionIds.add(sid);
  }

  // Hot path: resolve active sessions from Redis first
  const sessionMap = new Map();
  const missingIds = [];

  await Promise.all(
    Array.from(sessionIds).map(async (sid) => {
      const cached = await getCachedSession(sid);
      if (cached && cached.employeeId === userId) {
        sessionMap.set(sid, cached);
      } else {
        missingIds.push(sid);
      }
    }),
  );

  // Cache miss fallback: fetch missing sessions + user profile from Postgres
  if (missingIds.length > 0) {
    const [sessions, userRows] = await Promise.all([
      db
        .select()
        .from(employeeTrackingSessions)
        .where(
          and(
            inArray(employeeTrackingSessions.id, missingIds),
            eq(employeeTrackingSessions.employeeId, userId),
          ),
        ),
      db
        .select({ name: users.name, email: users.email, phone: users.phone })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
    ]);

    const userRow = userRows[0];
    for (const s of sessions) {
      const entry = {
        id: s.id,
        employeeId: s.employeeId,
        deviceId: s.deviceId,
        status: s.status,
        userName: userRow?.name || "Field Rep",
        userEmail: userRow?.email || null,
        userPhone: userRow?.phone || null,
      };
      sessionMap.set(s.id, entry);
      if (s.status === "ACTIVE") {
        await cacheActiveSession(s.id, entry);
      }
    }
  }

  if (sessionMap.size !== sessionIds.size) {
    return apiError("Tracking session not found", "SESSION_NOT_FOUND", 404);
  }

  for (const sess of sessionMap.values()) {
    if (sess.status !== "ACTIVE") {
      return apiError(
        "Tracking session is not active",
        "SESSION_NOT_ACTIVE",
        409,
      );
    }
  }

  // Filter out noisy low-accuracy fixes (> 150m) to keep DB lean
  const usablePoints = rawPoints.filter(
    (pt) => pt.accuracy === null || pt.accuracy === undefined || pt.accuracy <= MAX_ACCEPTABLE_ACCURACY_METERS,
  );
  const filteredCount = rawPoints.length - usablePoints.length;

  const now = new Date();
  let inserted = [];

  if (usablePoints.length > 0) {
    const rowsToInsert = usablePoints.map((pt) => {
      const sid = pt.sessionId || defaultSessionId;
      const sess = sessionMap.get(sid);
      return {
        employeeId: userId,
        sessionId: sid,
        deviceId: deviceId || sess?.deviceId || null,
        latitude: pt.latitude,
        longitude: pt.longitude,
        accuracy: pt.accuracy ?? null,
        altitude: pt.altitude ?? null,
        speed: pt.speed ?? null,
        heading: pt.heading ?? null,
        capturedAt: new Date(pt.capturedAt),
        receivedAt: now,
        idempotencyKey: pt.idempotencyKey || null,
      };
    });

    inserted = await db
      .insert(employeeLocationHistory)
      .values(rowsToInsert)
      .onConflictDoNothing({ target: employeeLocationHistory.idempotencyKey })
      .returning({ id: employeeLocationHistory.id });
  }

  const firstSess = sessionMap.values().next().value;
  const resolvedDeviceId = deviceId || firstSess?.deviceId || null;

  // Throttled device heartbeat update (at most once per 15 min)
  if (resolvedDeviceId && (await shouldUpdateDeviceHeartbeat(resolvedDeviceId))) {
    await db
      .update(employeeTrackingDevices)
      .set({ lastActiveAt: now, updatedAt: now })
      .where(
        and(
          eq(employeeTrackingDevices.id, resolvedDeviceId),
          eq(employeeTrackingDevices.userId, userId),
        ),
      );
  }

  // Update Redis live location with chronologically latest usable point (or raw if all filtered)
  const sourceForLive = usablePoints.length > 0 ? usablePoints : rawPoints;
  const sorted = [...sourceForLive].sort(
    (a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime(),
  );
  const latest = sorted[0];
  const liveSess = sessionMap.get(latest.sessionId || defaultSessionId);

  await Promise.all([
    setLiveLocation(userId, {
      name: liveSess?.userName || "Field Rep",
      email: liveSess?.userEmail || null,
      phone: liveSess?.userPhone || null,
      sessionId: latest.sessionId || defaultSessionId,
      deviceId: resolvedDeviceId,
      latitude: latest.latitude,
      longitude: latest.longitude,
      accuracy: latest.accuracy ?? null,
      speed: latest.speed ?? null,
      heading: latest.heading ?? null,
      capturedAt: latest.capturedAt,
    }),
    invalidateDailyActivity(userId, getIstDate()),
  ]);

  const accepted = inserted.length;
  const duplicates = Math.max(0, usablePoints.length - accepted);

  ctx.log("TRACKING_LOCATIONS_INGESTED", {
    userId,
    accepted,
    duplicates,
    filtered: filteredCount,
  });

  return apiSuccess(
    "Locations synced",
    {
      accepted,
      duplicates,
      filtered: filteredCount,
      inserted: accepted,
      acceptedIds: inserted.map((r) => r.id),
    },
    200,
  );
}

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
  rateLimit: LOCATION_BATCH_RATE_LIMIT,
});
