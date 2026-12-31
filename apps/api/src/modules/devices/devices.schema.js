import { z } from "zod";

export const registerDeviceSchema = z.object({
  deviceIdentifier: z
    .string()
    .trim()
    .min(3, "Device identifier is required")
    .max(128),
  deviceName: z.string().trim().min(1).max(120).optional(),
  platform: z.enum(["android", "ios"]).default("android"),
  osVersion: z.string().trim().min(1).max(40).optional(),
  appVersion: z.string().trim().min(1).max(40).optional(),
});

export function serializeDevice(device) {
  if (!device) return null;
  return {
    id: device.id,
    deviceIdentifier: device.deviceIdentifier,
    deviceName: device.deviceName ?? null,
    platform: device.platform,
    osVersion: device.osVersion ?? null,
    appVersion: device.appVersion ?? null,
    isActive: device.isActive,
    registeredAt: device.registeredAt,
    lastActiveAt: device.lastActiveAt,
    revokedAt: device.revokedAt ?? null,
  };
}
