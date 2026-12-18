import { crmUserRoles, db, users } from "@repo/db";
import { and, eq, isNull } from "drizzle-orm";

const staffRoles = new Set(["sales_lead", "counsellor", "bda", "telecaller"]);

// Resolve grants from current rows on every request. Never inherit CRM rights
// from the signed cookie, a browser persona or a client-supplied scope.
export async function canUseCrm(session) {
  if (!session?.userId) return { authorized: false, reason: "NO_SESSION" };
  const rows = await db
    .select({
      id: users.id, name: users.name, email: users.email, role: users.role,
      team: users.team, grant: crmUserRoles.role,
    })
    .from(users)
    .leftJoin(crmUserRoles, and(
      eq(crmUserRoles.userId, users.id),
      isNull(crmUserRoles.revokedAt)
    ))
    .where(eq(users.id, session.userId));

  if (!rows.length) return { authorized: false, reason: "UNKNOWN_USER" };
  const { grant, ...user } = rows[0];
  const crmRoles = rows.map(row => row.grant).filter(Boolean);
  const manager = ["ADMIN", "MANAGER"].includes(user.role) ||
    crmRoles.some(role => ["crm_admin", "sales_manager"].includes(role));
  const authorized = manager || user.role === "SALES" || crmRoles.some(role => staffRoles.has(role));
  Object.assign(session, { role: user.role, crmRoles, user, scopedToUser: !manager });
  return { authorized, reason: authorized ? "CRM_STAFF" : "NO_CRM_PERMISSION" };
}

// Unscoped handlers require management access until they implement owner checks.
export async function canAccessCrm(session) {
  const access = await canUseCrm(session);
  if (!access.authorized) return access;
  return session.scopedToUser
    ? { authorized: false, reason: "MANAGER_REQUIRED" }
    : { authorized: true, reason: "CRM_MANAGER" };
}

// Financial and simulated endpoints must stay closed even to managers until
// their individual persistence and reconciliation tests pass.
export function crmReleaseHold() {
  return { authorized: false, reason: "CRM_RELEASE_HOLD" };
}
