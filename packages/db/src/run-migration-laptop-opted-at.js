import { neon } from "@neondatabase/serverless";

const dbUrl = process.env.DATABASE_URL;
if (!dbUrl) {
  throw new Error("DATABASE_URL is required to run this migration.");
}

const sql = neon(dbUrl);

async function run() {
  console.log("Adding laptop_opted_at column to students table...");

  try {
    await sql`ALTER TABLE "students" ADD COLUMN IF NOT EXISTS "laptop_opted_at" timestamp;`;
    console.log("laptop_opted_at column ensured.");

    await sql`UPDATE "students" SET "laptop_opted_at" = "created_at" WHERE "laptop_opted" = true AND "laptop_opted_at" IS NULL;`;
    console.log("Backfilled laptop_opted_at for existing opted students.");
  } catch (e) {
    console.error("Failed to add laptop_opted_at column:", e.message);
  }

  console.log("Migration complete!");
}

run().catch(console.error);
