import { eq } from "drizzle-orm";
import { db, institutions } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingAdmin,
  updateInstitutionSchema,
} from "@/modules/tracking/tracking.schema";

async function patchHandler(req, { context }) {
  const { id } = (await context?.params) || {};
  if (!id) {
    return apiError("Missing institution ID", "INVALID_ID", 400);
  }

  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON payload", "INVALID_JSON", 400);
  }

  const parsed = updateInstitutionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid institution payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const updates = { updatedAt: new Date() };
  for (const key of [
    "name",
    "contactPerson",
    "phone",
    "email",
    "address",
    "latitude",
    "longitude",
    "isActive",
  ]) {
    if (parsed.data[key] !== undefined) {
      updates[key] = parsed.data[key] === "" ? null : parsed.data[key];
    }
  }

  const [updated] = await db
    .update(institutions)
    .set(updates)
    .where(eq(institutions.id, id))
    .returning();

  if (!updated) {
    return apiError("Institution not found", "NOT_FOUND", 404);
  }

  return apiSuccess("Institution updated", { institution: updated });
}

export const PATCH = createProtectedRoute(patchHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});
