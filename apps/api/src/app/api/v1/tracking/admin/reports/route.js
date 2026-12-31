import { and, eq, gte, lte } from "drizzle-orm";
import {
  db,
  employeeTrackingSessions,
  employeeVisits,
  users,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import { canAccessTrackingAdmin } from "@/modules/tracking/tracking.schema";

async function getHandler(req) {
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const sessionConds = [];
  const visitConds = [];
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    const start = new Date(`${from}T00:00:00.000+05:30`);
    sessionConds.push(gte(employeeTrackingSessions.startedAt, start));
    visitConds.push(gte(employeeVisits.checkInAt, start));
  }
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    const end = new Date(`${to}T23:59:59.999+05:30`);
    sessionConds.push(lte(employeeTrackingSessions.startedAt, end));
    visitConds.push(lte(employeeVisits.checkInAt, end));
  }

  const [reps, sessions, visits] = await Promise.all([
    db
      .select({ id: users.id, name: users.name, email: users.email, phone: users.phone })
      .from(users)
      .where(eq(users.role, "OUTSIDE_SALES")),
    sessionConds.length
      ? db.select().from(employeeTrackingSessions).where(and(...sessionConds))
      : db.select().from(employeeTrackingSessions),
    visitConds.length
      ? db.select().from(employeeVisits).where(and(...visitConds))
      : db.select().from(employeeVisits),
  ]);

  const report = reps.map((rep) => {
    const repSessions = sessions.filter((s) => s.employeeId === rep.id);
    const repVisits = visits.filter((v) => v.employeeId === rep.id);
    let totalMinutes = 0;
    for (const s of repSessions) {
      const end = s.endedAt ? new Date(s.endedAt).getTime() : Date.now();
      const start = new Date(s.startedAt).getTime();
      if (end > start) totalMinutes += Math.round((end - start) / 60000);
    }
    return {
      employeeId: rep.id,
      name: rep.name,
      email: rep.email,
      phone: rep.phone,
      totalSessions: repSessions.length,
      activeSessions: repSessions.filter((s) => s.status === "ACTIVE").length,
      totalHours: Number((totalMinutes / 60).toFixed(1)),
      totalVisits: repVisits.length,
      completedVisits: repVisits.filter((v) => v.status === "CHECKED_OUT").length,
    };
  });

  return apiSuccess("Field sales report fetched", { report });
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingAdmin(session?.role),
    reason: "TRACKING_ADMIN_MANAGER_ONLY",
  }),
});
