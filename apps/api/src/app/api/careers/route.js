import { db, jobPostings } from "@repo/db";
import { desc, eq } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { publicAllow } from "@/lib/permissions";
import { serializeJobForPublic } from "@/modules/careers/careers.schema";

async function getHandler() {
  const rows = await db
    .select()
    .from(jobPostings)
    .where(eq(jobPostings.isActive, true))
    .orderBy(desc(jobPostings.createdAt));

  return Response.json(rows.map(serializeJobForPublic));
}

export const GET = createProtectedRoute(getHandler, {
  isPublic: true,
  policy: publicAllow,
});
