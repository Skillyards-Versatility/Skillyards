import { db, courses } from "@repo/db";
import { asc, eq } from "drizzle-orm";
import {
  createCourseSchema,
  formatCourseDisplayName,
} from "@/modules/courses/courses.schema";
import { createProtectedRoute } from "@/lib/middleware";
import { canAccessStudent } from "@/lib/permissions";

async function getHandler(req) {
  const { searchParams } = new URL(req.url);
  const includeAll = searchParams.get("all") === "true";

  const rows = includeAll
    ? await db.select().from(courses).orderBy(asc(courses.category), asc(courses.name))
    : await db
        .select()
        .from(courses)
        .where(eq(courses.isActive, true))
        .orderBy(asc(courses.category), asc(courses.name));

  return Response.json(rows);
}

async function postHandler(req, { ctx }) {
  if (!["ADMIN", "MANAGER"].includes(ctx.session.role)) {
    return Response.json(
      { error: "Admin or Manager access required" },
      { status: 403 },
    );
  }

  const body = await req.json();
  const parsed = createCourseSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const { name, category, defaultFee, durationMonths, isActive } = parsed.data;
  const displayName = formatCourseDisplayName(category, name);

  try {
    const [created] = await db
      .insert(courses)
      .values({
        name,
        category,
        displayName,
        defaultFee: defaultFee ?? null,
        durationMonths: durationMonths ?? null,
        isActive,
      })
      .returning();

    ctx.log("COURSE_CREATED", { courseId: created.id, displayName });
    return Response.json(created, { status: 201 });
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

export const GET = createProtectedRoute(getHandler, {
  policy: canAccessStudent,
});

export const POST = createProtectedRoute(postHandler, {
  policy: canAccessStudent,
});
