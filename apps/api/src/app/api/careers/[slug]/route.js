import { db, jobPostings } from "@repo/db";
import { and, eq } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { publicAllow } from "@/lib/permissions";
import { serializeJobForPublic } from "@/modules/careers/careers.schema";

async function getHandler(req, { context }) {
  const { slug } = (await context?.params) || {};
  if (!slug) {
    return Response.json({ error: "Missing slug" }, { status: 400 });
  }

  const [job] = await db
    .select()
    .from(jobPostings)
    .where(and(eq(jobPostings.slug, slug), eq(jobPostings.isActive, true)))
    .limit(1);

  if (!job) {
    return Response.json({ error: "Job not found" }, { status: 404 });
  }

  return Response.json(serializeJobForPublic(job));
}

export const GET = createProtectedRoute(getHandler, {
  isPublic: true,
  policy: publicAllow,
});
