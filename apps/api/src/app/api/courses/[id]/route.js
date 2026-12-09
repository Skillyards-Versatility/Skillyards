import { db, courses } from "@repo/db";
import { eq } from "drizzle-orm";
import {
  updateCourseSchema,
  formatCourseDisplayName,
} from "@/modules/courses/courses.schema";
import { createProtectedRoute } from "@/lib/middleware";
import { canAccessStudent } from "@/lib/permissions";

async function patchHandler(req, { context, ctx }) {
  if (!["ADMIN", "MANAGER"].includes(ctx.session.role)) {
    return Response.json(
      { error: "Admin or Manager access required" },
      { status: 403 },
    );
  }

  const { id } = await context.params;
  const body = await req.json();
  const parsed = updateCourseSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const [existing] = await db
    .select()
    .from(courses)
    .where(eq(courses.id, id))
    .limit(1);

  if (!existing) {
    return Response.json({ error: "Course not found" }, { status: 404 });
  }

  const nextName = parsed.data.name ?? existing.name;
  const nextCategory = parsed.data.category ?? existing.category;
  const displayName = formatCourseDisplayName(nextCategory, nextName);

  const setValues = {
    name: nextName,
    category: nextCategory,
    displayName,
    updatedAt: new Date(),
  };

  if (parsed.data.defaultFee !== undefined) {
    setValues.defaultFee = parsed.data.defaultFee;
  }
  if (parsed.data.durationMonths !== undefined) {
    setValues.durationMonths = parsed.data.durationMonths;
  }
  if (parsed.data.isActive !== undefined) {
    setValues.isActive = parsed.data.isActive;
  }

  try {
    const [updated] = await db
      .update(courses)
      .set(setValues)
      .where(eq(courses.id, id))
      .returning();

    ctx.log("COURSE_UPDATED", { courseId: id, displayName });
    return Response.json(updated);
  } catch (err) {
    if (err?.code === "23505" || err?.message?.includes("unique")) {
      return Response.json(
        { error: `Course "${displayName}" already exists.` },
        { status: 409 },
      );
    }
    throw err;
  }
}

export const PATCH = createProtectedRoute(patchHandler, {
  policy: canAccessStudent,
});
