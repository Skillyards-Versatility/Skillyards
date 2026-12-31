import crypto from "crypto";
import { db, jobPostings, jobApplications } from "@repo/db";
import { and, eq } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { publicAllow } from "@/lib/permissions";
import { uploadPdfToR2 } from "@/integrations/r2/r2.client";
import { getResend } from "@/modules/notifications/resend.client";
import { verifyCaptcha } from "@/integrations/captcha/captcha";

const MAX_RESUME_BYTES = 3 * 1024 * 1024; // 3 MB

const CAREERS_APPLY_RATE_LIMIT = {
  prefix: "careers-apply",
  burst: { limit: 5, windowMs: 60000 },
  hourly: { limit: 15 },
  daily: { limit: 40 },
};

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function postHandler(req) {
  const formData = await req.formData();

  const jobId = String(formData.get("job_role_id") || "").trim();
  const isOpenApplication = !jobId || jobId === "open";
  const desiredRole = String(formData.get("desired_role") || "").trim();
  const firstName = String(formData.get("first_name") || "").trim();
  const lastName = String(formData.get("last_name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const phone = String(formData.get("phone") || "").trim();
  const location = String(formData.get("location") || "").trim();
  const experience = String(formData.get("experience") || "").trim();
  const portfolio = String(formData.get("portfolio") || "").trim();
  const motivation = String(formData.get("motivation") || "").trim();
  const resume = formData.get("resume");
  const captchaToken = String(formData.get("captchaToken") || "").trim();

  if (!captchaToken) {
    return Response.json(
      { message: "Captcha verification failed." },
      { status: 400 },
    );
  }

  const isValidCaptcha = await verifyCaptcha(captchaToken, {
    action: "careers_apply",
  });
  if (!isValidCaptcha) {
    return Response.json(
      { message: "Captcha verification failed. Please try again." },
      { status: 403 },
    );
  }

  if (!firstName || !email || !phone || !experience) {
    return Response.json(
      { message: "Please fill all required fields." },
      { status: 400 },
    );
  }

  if (isOpenApplication && !desiredRole) {
    return Response.json(
      { message: "Please specify your preferred role or department." },
      { status: 400 },
    );
  }

  if (!isValidEmail(email)) {
    return Response.json(
      { message: "Please enter a valid email address." },
      { status: 400 },
    );
  }

  if (!resume || typeof resume === "string" || typeof resume.arrayBuffer !== "function") {
    return Response.json(
      { message: "PDF resume is required." },
      { status: 400 },
    );
  }

  if (resume.size > MAX_RESUME_BYTES) {
    return Response.json(
      { message: "Resume must be 3 MB or smaller." },
      { status: 400 },
    );
  }

  const buffer = Buffer.from(await resume.arrayBuffer());
  if (buffer.subarray(0, 4).toString("ascii") !== "%PDF") {
    return Response.json(
      { message: "Only valid PDF files are allowed." },
      { status: 400 },
    );
  }

  let job = null;
  if (!isOpenApplication) {
    const [found] = await db
      .select()
      .from(jobPostings)
      .where(and(eq(jobPostings.id, jobId), eq(jobPostings.isActive, true)))
      .limit(1);

    if (!found) {
      return Response.json(
        { message: "This job posting is no longer active." },
        { status: 404 },
      );
    }

    if (
      found.applyDeadline &&
      new Date(found.applyDeadline).getTime() < Date.now()
    ) {
      return Response.json(
        { message: "Applications for this role have closed." },
        { status: 400 },
      );
    }
    job = found;
  }

  const folderKey = job ? job.id : "open";
  const resumeKey = `resumes/${folderKey}/${crypto.randomUUID()}.pdf`;
  await uploadPdfToR2({ key: resumeKey, buffer });

  const [created] = await db
    .insert(jobApplications)
    .values({
      jobId: job ? job.id : null,
      desiredRole: isOpenApplication ? desiredRole : null,
      firstName,
      lastName: lastName || null,
      email,
      phone,
      location: location || null,
      experience,
      portfolio: portfolio || null,
      motivation: motivation || null,
      resumeKey,
      resumeFilename: resume.name || "resume.pdf",
      status: "NEW",
    })
    .returning();

  // Best-effort HR notification + candidate acknowledgement via Resend
  try {
    const resend = getResend();
    if (resend) {
      const hrEmail =
        process.env.HR_NOTIFICATION_EMAIL ||
        process.env.ADMIN_EMAIL ||
        "hr@skillyards.in";
      const from = process.env.RESEND_FROM || "SkillYards Careers <no-reply@skillyards.in>";

      const roleLabel = job
        ? `${job.title} (${job.department})`
        : `Open Application — ${desiredRole}`;
      const roleTitle = job ? job.title : `Open Application (${desiredRole})`;

      await Promise.allSettled([
        resend.emails.send({
          from,
          to: hrEmail,
          subject: `New Job Application: ${roleTitle} — ${firstName} ${lastName}`.trim(),
          html: `
            <h2>New Application Received</h2>
            <p><strong>Role:</strong> ${roleLabel}</p>
            <p><strong>Candidate:</strong> ${firstName} ${lastName}</p>
            <p><strong>Email:</strong> ${email}</p>
            <p><strong>Phone:</strong> ${phone}</p>
            <p><strong>Location:</strong> ${location || "N/A"}</p>
            <p><strong>Experience:</strong> ${experience}</p>
            <p><strong>Portfolio:</strong> ${portfolio || "N/A"}</p>
            <p><strong>Motivation:</strong> ${motivation || "N/A"}</p>
            <p>Review the resume inside <strong>admin.skillyards.in/careers</strong>.</p>
          `,
        }),
        resend.emails.send({
          from,
          to: email,
          subject: `Application Received — ${roleTitle} at SkillYards`,
          html: `
            <p>Hi ${firstName},</p>
            <p>Thank you for applying for <strong>${roleTitle}</strong> at SkillYards.</p>
            <p>Our hiring team has received your application and resume. If your profile matches our requirements, we will reach out shortly.</p>
            <p>Best regards,<br/>SkillYards Hiring Team</p>
          `,
        }),
      ]);
    }
  } catch (err) {
    console.error("[CAREERS][EMAIL_WARN]", err.message);
  }

  return Response.json(
    {
      success: true,
      applicationId: created.id,
      message: "Application submitted successfully.",
    },
    { status: 201 },
  );
}

export const POST = createProtectedRoute(postHandler, {
  isPublic: true,
  policy: publicAllow,
  rateLimit: CAREERS_APPLY_RATE_LIMIT,
});
