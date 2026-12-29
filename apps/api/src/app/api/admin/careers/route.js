import { db, jobPostings, jobApplications } from "@repo/db";
import { desc, eq, sql } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { ROLES } from "@/lib/permissions";
import {
  createJobSchema,
  slugifyTitle,
} from "@/modules/careers/careers.schema";

const careersPolicy = (session) => ({
  authorized: [ROLES.ADMIN, ROLES.MANAGER, ROLES.HR].includes(session.role),
  reason: "CAREERS_ROLE_CHECK",
});

async function getHandler() {
  const jobs = await db
    .select({
      id: jobPostings.id,
      title: jobPostings.title,
      slug: jobPostings.slug,
      department: jobPostings.department,
      employmentType: jobPostings.employmentType,
      location: jobPostings.location,
      experienceMin: jobPostings.experienceMin,
      experienceMax: jobPostings.experienceMax,
      salaryMin: jobPostings.salaryMin,
      salaryMax: jobPostings.salaryMax,
      description: jobPostings.description,
      responsibilities: jobPostings.responsibilities,
      requirements: jobPostings.requirements,
      skills: jobPostings.skills,
      applyDeadline: jobPostings.applyDeadline,
      isActive: jobPostings.isActive,
      createdAt: jobPostings.createdAt,
      updatedAt: jobPostings.updatedAt,
      applicantCount: sql`count(${jobApplications.id})::int`,
    })
    .from(jobPostings)
    .leftJoin(jobApplications, eq(jobPostings.id, jobApplications.jobId))
    .groupBy(jobPostings.id)
    .orderBy(desc(jobPostings.createdAt));

  return Response.json(jobs);
}

async function postHandler(req, { ctx }) {
  const body = await req.json();
  const parsed = createJobSchema.safeParse(body);

  if (!parsed.success) {
    return Response.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;
  let slug = data.slug || slugifyTitle(data.title);
  if (!slug) slug = `role-${Date.now()}`;

  // Ensure slug uniqueness
  const [existing] = await db
    .select({ id: jobPostings.id })
    .from(jobPostings)
    .where(eq(jobPostings.slug, slug))
    .limit(1);

  if (existing) {
    slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
  }

  const [created] = await db
    .insert(jobPostings)
    .values({
      title: data.title,
      slug,
      department: data.department,
      employmentType: data.employmentType,
      location: data.location,
      experienceMin: data.experienceMin ?? 0,
      experienceMax: data.experienceMax ?? null,
      salaryMin: data.salaryMin ?? null,
      salaryMax: data.salaryMax ?? null,
      description: data.description,
      responsibilities: data.responsibilities ?? null,
      requirements: data.requirements ?? null,
      skills: data.skills ?? null,
      applyDeadline: data.applyDeadline ? new Date(data.applyDeadline) : null,
      isActive: data.isActive ?? true,
      createdBy: ctx.session.userId || null,
    })
    .returning();

  ctx.log("JOB_POSTING_CREATED", { jobId: created.id, slug: created.slug });
  return Response.json(created, { status: 201 });
}

export const GET = createProtectedRoute(getHandler, { policy: careersPolicy });
export const POST = createProtectedRoute(postHandler, { policy: careersPolicy });
