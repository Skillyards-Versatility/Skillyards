import { and, asc, eq, ilike } from "drizzle-orm";
import { db, institutions } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiError, apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import {
  canAccessTrackingEmployee,
  createInstitutionSchema,
} from "@/modules/tracking/tracking.schema";

async function getHandler(req) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim();

  const whereClause = q
    ? and(eq(institutions.isActive, true), ilike(institutions.name, `%${q}%`))
    : eq(institutions.isActive, true);

  const rows = await db
    .select()
    .from(institutions)
    .where(whereClause)
    .orderBy(asc(institutions.name));

  return apiSuccess("Institutions fetched", { institutions: rows });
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

  ctx.log("INSTITUTION_CREATED", {
    institutionId: created.id,
    userId: ctx.session.userId,
  });

  return apiSuccess("Institution created", { institution: created }, 201);
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});

export const POST = createProtectedRoute(postHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
