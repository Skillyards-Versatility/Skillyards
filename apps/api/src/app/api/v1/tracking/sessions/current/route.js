import { and, desc, eq } from "drizzle-orm";
import {
  db,
  employeeTrackingSessions,
  employeeVisits,
  institutions,
} from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import { canAccessTrackingEmployee } from "@/modules/tracking/tracking.schema";

async function getHandler(req, { ctx }) {
  const userId = ctx.session.userId;

  const [activeSession] = await db
    .select()
    .from(employeeTrackingSessions)
    .where(
      and(
        eq(employeeTrackingSessions.employeeId, userId),
        eq(employeeTrackingSessions.status, "ACTIVE"),
      ),
    )
    .orderBy(desc(employeeTrackingSessions.startedAt))
    .limit(1);

  const [openVisit] = await db
    .select({
      id: employeeVisits.id,
      institutionId: employeeVisits.institutionId,
      institutionName: institutions.name,
      checkInAt: employeeVisits.checkInAt,
      status: employeeVisits.status,
      notes: employeeVisits.notes,
    })
    .from(employeeVisits)
    .leftJoin(institutions, eq(employeeVisits.institutionId, institutions.id))
    .where(
      and(
        eq(employeeVisits.employeeId, userId),
        eq(employeeVisits.status, "CHECKED_IN"),
      ),
    )
    .orderBy(desc(employeeVisits.checkInAt))
    .limit(1);

  return apiSuccess("Current duty state fetched", {
    session: activeSession || null,
    openVisit: openVisit || null,
  });
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
