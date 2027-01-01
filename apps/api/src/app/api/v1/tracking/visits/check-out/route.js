import { and, eq } from "drizzle-orm";
import { db, employeeVisits } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { getIstDate } from "@/lib/ist";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingEmployee,
  checkOutSchema,
} from "@/modules/tracking/tracking.schema";
import { invalidateDailyActivity } from "@/modules/tracking/tracking.redis";

async function postHandler(req, { ctx }) {
  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON payload", "INVALID_JSON", 400);
  }

  const parsed = checkOutSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid check-out payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const userId = ctx.session.userId;
  const { visitId, latitude, longitude, notes } = parsed.data;
  const now = new Date();

  const [existing] = await db
    .select()
    .from(employeeVisits)
    .where(
      and(
        eq(employeeVisits.id, visitId),
        eq(employeeVisits.employeeId, userId),
      ),
    )
    .limit(1);

  if (!existing) {
    return apiError("Visit not found", "VISIT_NOT_FOUND", 404);
  }

  if (existing.status === "CHECKED_OUT") {
    return apiError("Visit already checked out", "ALREADY_CHECKED_OUT", 409);
  }

  const [updated] = await db
    .update(employeeVisits)
    .set({
      checkOutAt: now,
      checkOutLatitude: latitude ?? null,
      checkOutLongitude: longitude ?? null,
      notes: notes !== undefined ? notes : existing.notes,
      status: "CHECKED_OUT",
      updatedAt: now,
    })
    .where(eq(employeeVisits.id, existing.id))
    .returning();

  await invalidateDailyActivity(userId, getIstDate());

  ctx.log("VISIT_CHECKED_OUT", { userId, visitId: updated.id });
  return apiSuccess("Checked out successfully", { visit: updated });
}

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
