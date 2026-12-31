import { db, jobPostings } from "@repo/db";
import { eq } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { ROLES } from "@/lib/permissions";
import { updateJobSchema } from "@/modules/careers/careers.schema";

const careersPolicy = (session) => ({
  authorized: [ROLES.ADMIN, ROLES.MANAGER, ROLES.HR].includes(session.role),
  reason: "CAREERS_ROLE_CHECK",
});

async function patchHandler(req, { context, ctx }) {
  const { id } = (await context?.params) || {};
  const body = await req.json();
  const parsed = updateJobSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;
  const updates = { updatedAt: new Date() };
  for (const key of [
    "title",
    "slug",
    "department",
    "employmentType",
    "location",
    "experienceMin",
    "experienceMax",
    "salaryMin",
    "salaryMax",
    "description",
    "responsibilities",
    "requirements",
    "skills",
    "isActive",
  ]) {
    if (data[key] !== undefined) updates[key] = data[key];
  }
  if (data.applyDeadline !== undefined) {
    updates.applyDeadline = data.applyDeadline ? new Date(data.applyDeadline) : null;
  }

  try {
    const [updated] = await db
      .update(jobPostings)
      .set(updates)
      .where(eq(jobPostings.id, id))
      .returning();

    if (!updated) {
      return Response.json({ error: "Job posting not found" }, { status: 404 });
    }

    ctx.log("JOB_POSTING_UPDATED", { jobId: id });
    return Response.json(updated);
  } catch (err) {
    if (err?.code === "23505" || err?.message?.includes("unique")) {
      return Response.json(
        { error: "Slug already exists for another job posting." },
        { status: 409 },
      );
    }
    throw err;
  }
}

async function deleteHandler(req, { context, ctx }) {
  const { id } = (await context?.params) || {};
  const [deleted] = await db
    .delete(jobPostings)
    .where(eq(jobPostings.id, id))
    .returning();

  if (!deleted) {
    return Response.json({ error: "Job posting not found" }, { status: 404 });
  }

  ctx.log("JOB_POSTING_DELETED", { jobId: id });
  return Response.json({ success: true, id });
}

export const PATCH = createProtectedRoute(patchHandler, { policy: careersPolicy });
export const DELETE = createProtectedRoute(deleteHandler, { policy: careersPolicy });
