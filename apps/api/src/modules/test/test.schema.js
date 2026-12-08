import { z } from "zod";

export const HONEYPOT_FIELDS = ["website", "company"];

export const registerTestSchema = z
  .object({
    name: z
      .string()
      .min(2, "Name is required")
      .max(50, "Name must be less than 50 characters")
      .trim(),

    email: z.string().email("Invalid email address").toLowerCase().trim(),

    phone: z
      .string()
      .transform((val) => val.replace(/\D/g, ""))
      .transform((val) => {
        if (val.length === 12 && val.startsWith("91")) {
          return val.slice(2);
        }
        return val;
      })
      .refine((val) => val.length === 10, {
        message: "Invalid phone number",
      }),

    captchaToken: z.string().optional(),

    website: z.string().optional(),
    company: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const honeypotFilled = HONEYPOT_FIELDS.some(
      (field) =>
        typeof data[field] === "string" && data[field].trim().length > 0,
    );
    if (honeypotFilled) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["website"],
        message: "Invalid input",
      });
    }
  });

export const uuidSchema = z.string().uuid("Invalid ID format");

export const startTestSchema = z.object({
  leadId: uuidSchema,
  topics: z
    .array(z.string().trim().min(1).max(50))
    .min(1, "Select at least one topic")
    .max(10, "Too many topics"),
});

export const submitTestSchema = z.object({
  sessionId: uuidSchema,
  answers: z
    .array(
      z.object({
        questionId: z.string().min(1).max(100),
        selectedOptionId: z.string().max(500).nullable().optional(),
      }),
    )
    .max(100, "Too many answers"),
});
