ALTER TABLE "leads"
  ADD COLUMN IF NOT EXISTS "enquiry_course" text,
  ADD COLUMN IF NOT EXISTS "name" text,
  ADD COLUMN IF NOT EXISTS "phone" text,
  ADD COLUMN IF NOT EXISTS "email" text;
--> statement-breakpoint
ALTER TABLE "counselling_sessions"
  ADD COLUMN IF NOT EXISTS "booked_by_id" uuid REFERENCES "users"("id") ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS "next_follow_up_date" date,
  ADD COLUMN IF NOT EXISTS "image_key" text;
--> statement-breakpoint
ALTER TABLE "leads" ALTER COLUMN "full_name" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "counselling_sessions"
  ADD COLUMN IF NOT EXISTS "lead_id" uuid REFERENCES "leads"("id");
--> statement-breakpoint
ALTER TABLE "follow_ups"
  ADD COLUMN IF NOT EXISTS "lead_id" uuid REFERENCES "leads"("id");
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "last_seen_at" timestamp;
