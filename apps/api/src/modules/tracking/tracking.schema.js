import { z } from "zod";
import { ROLES } from "../../lib/permissions.js";

export function canAccessTrackingEmployee(role) {
  return [ROLES.OUTSIDE_SALES, ROLES.ADMIN, ROLES.MANAGER].includes(role);
}

export function canAccessTrackingAdmin(role) {
  return [ROLES.ADMIN, ROLES.MANAGER].includes(role);
}

export const startSessionSchema = z.object({
  deviceId: z.string().uuid().optional(),
  startedAt: z.string().datetime({ offset: true }).optional(),
});

export const endSessionSchema = z.object({
  sessionId: z.string().uuid().optional(),
  endedAt: z.string().datetime({ offset: true }).optional(),
});

export const locationPointSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(128).optional(),
  sessionId: z.string().uuid().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().min(0).max(10000).nullable().optional(),
  altitude: z.number().min(-1000).max(20000).nullable().optional(),
  speed: z.number().min(0).max(500).nullable().optional(),
  heading: z.number().min(0).max(360).nullable().optional(),
  capturedAt: z.string().datetime({ offset: true }),
});

export const batchLocationsSchema = z
  .object({
    sessionId: z.string().uuid().optional(),
    deviceId: z.string().uuid().optional(),
    points: z.array(locationPointSchema).min(1).max(100).optional(),
    locations: z.array(locationPointSchema).min(1).max(100).optional(),
  })
  .refine((d) => (d.locations?.length || 0) > 0 || (d.points?.length || 0) > 0, {
    message: "Provide locations (or points) array with 1 to 100 items",
  });

export const createInstitutionSchema = z.object({
  name: z.string().trim().min(2).max(180),
  contactPerson: z.string().trim().max(120).nullable().optional(),
  phone: z.string().trim().max(30).nullable().optional(),
  email: z.string().trim().email().max(180).nullable().optional().or(z.literal("")),
  address: z.string().trim().max(400).nullable().optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
});

export const updateInstitutionSchema = createInstitutionSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const checkInSchema = z.object({
  sessionId: z.string().uuid().optional(),
  institutionId: z.string().uuid("Valid institutionId is required"),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const checkOutSchema = z.object({
  visitId: z.string().uuid("Valid visitId is required"),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

/**
 * Haversine distance in meters between two GPS coordinates.
 */
export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeRouteDistanceMeters(points = []) {
  if (!Array.isArray(points) || points.length < 2) return 0;
  let totalMeters = 0;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const dist = haversineMeters(
      prev.latitude,
      prev.longitude,
      curr.latitude,
      curr.longitude,
    );
    // Ignore obvious GPS teleportation (> 2km jump in a single interval) or tiny jitter (< 3m)
    if (dist >= 3 && dist <= 2000) {
      totalMeters += dist;
    }
  }
  return Math.round(totalMeters);
}

export function computeRouteDistanceKm(points = []) {
  return Number((computeRouteDistanceMeters(points) / 1000).toFixed(2));
}
