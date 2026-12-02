import {
  pgTable,
  uuid,
  text,
  integer,
  timestamp,
  boolean,
} from "drizzle-orm/pg-core";
import { batches } from "./batches.js";
import { users } from "./users.js";

export const students = pgTable("students", {
  id: uuid("id").primaryKey().defaultRandom(),

  name: text("name").notNull(),
  phone: text("phone"),
  email: text("email").unique(),

  totalFee: integer("total_fee").notNull(),
  finalFee: integer("final_fee").notNull(),
  courseName: text("course_name"),
  batchId: uuid("batch_id").references(() => batches.id),
  batchName: text("batch_name"),

  assignedTo: uuid("assigned_to").references(() => users.id, {
    onDelete: "set null",
  }),

  laptopOpted: boolean("laptop_opted").default(false).notNull(),
  laptopOptedAt: timestamp("laptop_opted_at"),

  photoKey: text("photo_key"),

  status: text("status").default("active").notNull(), // active | completed | dropped
  completedAt: timestamp("completed_at"),
  certificateKey: text("certificate_key"),
  placedCompany: text("placed_company"),

  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});
