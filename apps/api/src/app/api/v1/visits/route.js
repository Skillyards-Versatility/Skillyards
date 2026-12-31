import { and, desc, eq, gte, lte } from "drizzle-orm";
import { db, employeeVisits, institutions } from "@repo/db";
import { createProtectedRoute } from "@/lib/middleware";
import { getIstDate } from "@/lib/ist";
import { apiSuccess } from "@/modules/mobileAuth/mobileAuth.service";
import { canAccessTrackingEmployee } from "@/modules/tracking/tracking.schema";

async function getHandler(req, { ctx }) {
  const { searchParams } = new URL(req.url);
  const dateParam = searchParams.get("date");
  const targetDate =
    dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
      ? dateParam
      : getIstDate();

  const start = new Date(`${targetDate}T00:00:00.000+05:30`);
  const end = new Date(`${targetDate}T23:59:59.999+05:30`);

  const rows = await db
    .select({
      id: employeeVisits.id,
      institutionId: employeeVisits.institutionId,
      institutionName: institutions.name,
      address: institutions.address,
      visitedAt: employeeVisits.checkInAt,
      checkInAt: employeeVisits.checkInAt,
      checkOutAt: employeeVisits.checkOutAt,
      status: employeeVisits.status,
      notes: employeeVisits.notes,
    })
    .from(employeeVisits)
    .leftJoin(institutions, eq(employeeVisits.institutionId, institutions.id))
    .where(
      and(
        eq(employeeVisits.employeeId, ctx.session.userId),
        gte(employeeVisits.checkInAt, start),
        lte(employeeVisits.checkInAt, end),
      ),
    )
    .orderBy(desc(employeeVisits.checkInAt));

  return apiSuccess("Visits fetched", { visits: rows });
}

export const GET = createProtectedRoute(getHandler, {
  policy: (session) => ({
    authorized: canAccessTrackingEmployee(session?.role),
    reason: "FIELD_SALES_EMPLOYEE_ONLY",
  }),
});
