import { asc } from "drizzle-orm";
import { db, institutions } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingAdmin,
  createInstitutionSchema,
} from "@/modules/tracking/tracking.schema";

async function getHandler() {
  const rows = await db
    .select()
    .from(institutions)
    .orderBy(asc(institutions.name));

  return apiSuccess("All institutions fetched", { institutions: rows });
}

async function postHandler(req, { ctx }) {
  let body;
  try {
    body = await req.json();
  } catch {
    return apiError("Invalid JSON payload", "INVALID_JSON", 400);
  }

  const parsed = createInstitutionSchema.safeParse(body);
  if (!parsed.success) {
    return apiError(
      "Invalid institution payload",
      "VALIDATION_ERROR",
      400,
      parsed.error.flatten(),
    );
  }

  const data = parsed.data;
  const [created] = await db
    .insert(institutions)
    .values({
      name: data.name,
      contactPerson: data.contactPerson || null,
      phone: data.phone || null,
      email: data.email || null,
      address: data.address || null,
      latitude: data.latitude ?? null,
      longitude: data.longitude ?? null,
      createdBy: ctx.session.userId,
      isActive: true,
    })
    .returning();

  return apiSuccess("Institution created", { institution: created }, 201);
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});
