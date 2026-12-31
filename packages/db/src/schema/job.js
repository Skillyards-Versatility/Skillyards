import {
  pgTable,
  uuid,
  text,
  integer,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";

export const jobPostings = pgTable("job_postings", {
  id: uuid("id").primaryKey().defaultRandom(),
  title: text("title").notNull(),
  slug: text("slug").notNull().unique(),
  department: text("department").notNull(),
  employmentType: text("employment_type").notNull().default("Full-Time"),
  location: text("location").notNull().default("Agra, Uttar Pradesh"),
  experienceMin: integer("experience_min").default(0),
  experienceMax: integer("experience_max"),
  salaryMin: integer("salary_min"),
  salaryMax: integer("salary_max"),
  description: text("description").notNull(),
  responsibilities: text("responsibilities"),
  requirements: text("requirements"),
  skills: text("skills"),
  applyDeadline: timestamp("apply_deadline"),
  isActive: boolean("is_active").default(true).notNull(),
  createdBy: uuid("created_by"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const jobApplications = pgTable("job_applications", {
  id: uuid("id").primaryKey().defaultRandom(),
  jobId: uuid("job_id").references(() => jobPostings.id, {
    onDelete: "cascade",
  }),
  desiredRole: text("desired_role"),
  firstName: text("first_name").notNull(),
  lastName: text("last_name"),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  location: text("location"),
  experience: text("experience").notNull(),
  portfolio: text("portfolio"),
  motivation: text("motivation"),
  resumeKey: text("resume_key").notNull(),
  resumeFilename: text("resume_filename"),
  status: text("status").default("NEW").notNull(), // NEW | REVIEWING | SHORTLISTED | REJECTED | HIRED
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
