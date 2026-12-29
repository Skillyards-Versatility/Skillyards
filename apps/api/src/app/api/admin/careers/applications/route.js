import { db, jobApplications, jobPostings } from "@repo/db";
import { desc, eq } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { ROLES } from "@/lib/permissions";

const careersPolicy = (session) => ({
  authorized: [ROLES.ADMIN, ROLES.MANAGER, ROLES.HR].includes(session.role),
  reason: "CAREERS_ROLE_CHECK",
});

async function getHandler(req) {
  const { searchParams } = new URL(req.url);
  const jobId = searchParams.get("jobId");

  const query = db
    .select({
      id: jobApplications.id,
      jobId: jobApplications.jobId,
      desiredRole: jobApplications.desiredRole,
      jobTitle: jobPostings.title,
      jobDepartment: jobPostings.department,
      firstName: jobApplications.firstName,
      lastName: jobApplications.lastName,
      email: jobApplications.email,
      phone: jobApplications.phone,
      location: jobApplications.location,
      experience: jobApplications.experience,
      portfolio: jobApplications.portfolio,
      motivation: jobApplications.motivation,
      resumeKey: jobApplications.resumeKey,
      resumeFilename: jobApplications.resumeFilename,
      status: jobApplications.status,
      notes: jobApplications.notes,
      createdAt: jobApplications.createdAt,
    })
    .from(jobApplications)
    .leftJoin(jobPostings, eq(jobApplications.jobId, jobPostings.id));

  const rows = jobId
    ? await query.where(eq(jobApplications.jobId, jobId)).orderBy(desc(jobApplications.createdAt))
    : await query.orderBy(desc(jobApplications.createdAt));

  return Response.json(rows);
}

export const GET = createProtectedRoute(getHandler, { policy: careersPolicy });
