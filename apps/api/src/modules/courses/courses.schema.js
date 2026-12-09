import { z } from "zod";

export const COURSE_CATEGORIES = ["OJT", "OJD", "SHORT_TERM"];

const CATEGORY_LABELS = {
  OJT: "OJT",
  OJD: "OJD",
  SHORT_TERM: "Short Term",
};

export function formatCourseDisplayName(category, name) {
  const prefix = CATEGORY_LABELS[category] || category;
  return `${prefix} (${name.trim()})`;
}

export const createCourseSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Course name is required")
    .max(100, "Course name must be at most 100 characters"),
  category: z.enum(["OJT", "OJD", "SHORT_TERM"]),
  defaultFee: z.coerce.number().int().nonnegative().nullable().optional(),
  durationMonths: z.coerce.number().int().positive().max(60).nullable().optional(),
  isActive: z.boolean().optional().default(true),
});

export const updateCourseSchema = createCourseSchema.partial();
