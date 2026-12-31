import { z } from "zod";

export const APPLICATION_STATUSES = [
  "NEW",
  "REVIEWING",
  "SHORTLISTED",
  "REJECTED",
  "HIRED",
];

export const createJobSchema = z.object({
  title: z.string().trim().min(2).max(150),
  slug: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens")
    .optional(),
  department: z.string().trim().min(2).max(80),
  employmentType: z.string().trim().min(2).max(60).default("Full-Time"),
  location: z.string().trim().min(2).max(120).default("Agra, Uttar Pradesh"),
  experienceMin: z.coerce.number().int().min(0).max(50).nullable().optional(),
  experienceMax: z.coerce.number().int().min(0).max(50).nullable().optional(),
  salaryMin: z.coerce.number().int().min(0).nullable().optional(),
  salaryMax: z.coerce.number().int().min(0).nullable().optional(),
  description: z.string().trim().min(10),
  responsibilities: z.string().trim().nullable().optional(),
  requirements: z.string().trim().nullable().optional(),
  skills: z.string().trim().nullable().optional(),
  applyDeadline: z.string().datetime({ offset: true }).or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateJobSchema = createJobSchema.partial();

export const updateApplicationSchema = z.object({
  status: z.enum(["NEW", "REVIEWING", "SHORTLISTED", "REJECTED", "HIRED"]).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export function slugifyTitle(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/**
 * Normalize a jobPosting DB row for website & schema consumers (snake_case + camelCase)
 */
export function serializeJobForPublic(job) {
  if (!job) return null;
  return {
    id: job.id,
    title: job.title,
    slug: job.slug,
    department: job.department,
    employment_type: job.employmentType,
    employmentType: job.employmentType,
    location: job.location,
    experience_min: job.experienceMin,
    experience_max: job.experienceMax,
    salary_min: job.salaryMin,
    salary_max: job.salaryMax,
    description: job.description,
    responsibilities: job.responsibilities,
    requirements: job.requirements,
    skills: job.skills,
    apply_deadline: job.applyDeadline ? job.applyDeadline.toISOString() : null,
    validThrough: job.applyDeadline ? job.applyDeadline.toISOString() : null,
    datePosted: job.createdAt ? job.createdAt.toISOString() : null,
    created_at: job.createdAt ? job.createdAt.toISOString() : null,
    is_active: job.isActive,
  };
}
