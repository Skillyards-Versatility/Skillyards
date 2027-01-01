import { and, desc, eq } from "drizzle-orm";
import { db, employeeTrackingDevices } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import {
  apiSuccess,
  isAuthorizedMobileRole,
} from "@/modules/mobileAuth/mobileAuth.service";
import { serializeDevice } from "@/modules/devices/devices.schema";

async function getHandler(req, { ctx }) {
  const { searchParams } = new URL(req.url);
  const includeRevoked = searchParams.get("includeRevoked") === "true";

  const whereClause = includeRevoked
    ? eq(employeeTrackingDevices.userId, ctx.session.userId)
    : and(
        eq(employeeTrackingDevices.userId, ctx.session.userId),
        eq(employeeTrackingDevices.isActive, true),
      );

  const devices = await db
    .select()
    .from(employeeTrackingDevices)
    .where(whereClause)
    .orderBy(desc(employeeTrackingDevices.lastActiveAt));

  return apiSuccess("Devices fetched successfully", {
    devices: devices.map(serializeDevice),
  });
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: isAuthorizedMobileRole(session?.role),
    reason: "MOBILE_OUTSIDE_SALES_ONLY",
  }),
});
