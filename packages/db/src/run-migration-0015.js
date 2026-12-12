import { neon } from "@neondatabase/serverless";

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  throw new Error("DATABASE_URL is required to run this migration.");
}

const sql = neon(dbUrl);

async function run() {
  console.log("Adding columns to follow_ups table...");

  try {
    await sql`ALTER TABLE "follow_ups" ADD COLUMN IF NOT EXISTS "ai_status" text DEFAULT 'pending' NOT NULL;`;
    console.log("ai_status column ensured.");
  } catch (e) {
    console.error("Failed to add ai_status column:", e.message);
  }

  try {
    await sql`ALTER TABLE "follow_ups" ADD COLUMN IF NOT EXISTS "transcription" text;`;
    console.log("transcription column ensured.");
  } catch (e) {
    console.error("Failed to add transcription column:", e.message);
  }

  try {
    await sql`ALTER TABLE "follow_ups" ADD COLUMN IF NOT EXISTS "analysis" jsonb;`;
    console.log("analysis column ensured.");
  } catch (e) {
    console.error("Failed to add analysis column:", e.message);
  }

  console.log("Migration complete!");
}

run().catch(console.error);
