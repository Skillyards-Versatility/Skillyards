import { and, eq, inArray } from "drizzle-orm";
import {
  db,
  employeeLocationHistory,
  employeeTrackingDevices,
  employeeTrackingSessions,
  users,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  batchLocationsSchema,
  canAccessTrackingEmployee,
} from "@/modules/tracking/tracking.schema";
import { setLiveLocation } from "@/modules/tracking/tracking.redis";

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

  // Resolve sessionId per point and verify ownership + ACTIVE status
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

  const sessions = await db
    .select()
    .from(employeeTrackingSessions)
    .where(
      and(
        inArray(employeeTrackingSessions.id, Array.from(sessionIds)),
        eq(employeeTrackingSessions.employeeId, userId),
      ),
    );

  if (sessions.length !== sessionIds.size) {
    return apiError("Tracking session not found", "SESSION_NOT_FOUND", 404);
  }

  const inactive = sessions.find((s) => s.status !== "ACTIVE");
  if (inactive) {
    return apiError(
      "Tracking session is not active",
      "SESSION_NOT_ACTIVE",
      409,
    );
  }

  const sessionMap = new Map(sessions.map((s) => [s.id, s]));
  const now = new Date();

  const rowsToInsert = rawPoints.map((pt) => {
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

  const inserted = await db
    .insert(employeeLocationHistory)
    .values(rowsToInsert)
    .onConflictDoNothing({ target: employeeLocationHistory.idempotencyKey })
    .returning({ id: employeeLocationHistory.id });

  const resolvedDeviceId =
    deviceId || sessions[0]?.deviceId || null;

  if (resolvedDeviceId) {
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

  // Update Redis live location with chronologically latest point
  const sorted = [...rawPoints].sort(
    (a, b) => new Date(b.capturedAt).getTime() - new Date(a.capturedAt).getTime(),
  );
  const latest = sorted[0];

  const [userRow] = await db
    .select({ name: users.name, email: users.email, phone: users.phone })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  await setLiveLocation(userId, {
    name: userRow?.name || "Field Rep",
    email: userRow?.email || null,
    phone: userRow?.phone || null,
    sessionId: latest.sessionId || defaultSessionId,
    deviceId: resolvedDeviceId,
    latitude: latest.latitude,
    longitude: latest.longitude,
    accuracy: latest.accuracy ?? null,
    speed: latest.speed ?? null,
    heading: latest.heading ?? null,
    capturedAt: latest.capturedAt,
  });

  const accepted = inserted.length;
  const duplicates = rowsToInsert.length - accepted;

  ctx.log("TRACKING_LOCATIONS_INGESTED", {
    userId,
    accepted,
    duplicates,
  });

  return apiSuccess(
    "Locations synced",
    {
      accepted,
      duplicates,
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
