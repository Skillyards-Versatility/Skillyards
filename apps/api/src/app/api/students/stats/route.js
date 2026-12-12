import { db } from "@repo/db";
import { getDashboardStats } from "@/modules/students/student.service";
import { createProtectedRoute } from "@/lib/middleware";
import { STUDENT_READ_RATE_LIMIT } from "@/lib/rateLimiter";
import { canAccessStudent } from "@/lib/permissions";

/**
 * SECURED STUDENT STATS HANDLER (Dashboard)
 */
async function getHandler(req) {
  const { searchParams } = new URL(req.url);
  const scope = searchParams.get("scope") || "ongoing";
  const data = await getDashboardStats(db, scope);
  return Response.json(data);
}

// ── STRUCTURAL ENFORCEMENT ──
export const GET = createProtectedRoute(getHandler, {
  policy: canAccessStudent, // Using canAccessStudent with null resource for list/stats check
  rateLimit: STUDENT_READ_RATE_LIMIT,
});
