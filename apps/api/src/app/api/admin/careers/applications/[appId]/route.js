import { db, jobApplications } from "@repo/db";
import { eq } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { ROLES } from "@/lib/permissions";
import { updateApplicationSchema } from "@/modules/careers/careers.schema";

const careersPolicy = (session) => ({
  authorized: [ROLES.ADMIN, ROLES.MANAGER, ROLES.HR].includes(session.role),
  reason: "CAREERS_ROLE_CHECK",
});

async function patchHandler(req, { context, ctx }) {
  const { appId } = (await context?.params) || {};
  const body = await req.json();
  const parsed = updateApplicationSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const updates = { updatedAt: new Date() };
  if (parsed.data.status !== undefined) updates.status = parsed.data.status;
  if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;

  const [updated] = await db
    .update(jobApplications)
    .set(updates)
    .where(eq(jobApplications.id, appId))
    .returning();

  if (!updated) {
    return Response.json({ error: "Application not found" }, { status: 404 });
  }

  ctx.log("JOB_APPLICATION_UPDATED", {
    applicationId: appId,
    status: updated.status,
  });
  return Response.json(updated);
}

export const PATCH = createProtectedRoute(patchHandler, { policy: careersPolicy });
