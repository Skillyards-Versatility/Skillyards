import { leads, salesTeamMemberships, salesTeams, users } from "@repo/db";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

export const CAPACITY = 50;
export const ACTIVE = [
  "new",
  "contacted",
  "follow_up",
  "counselling_scheduled",
  "counselled",
  "qualified",
];

// Lock the recipient before counting. All assignment paths take lead locks
// first, then this same user lock, including bulk changes and queue claims.
export async function reserveOwner(tx, userId, rows) {
  if (rows.some((row) => !ACTIVE.includes(row.status)))
    throw new Error("Lead is closed");
  const [user] = await tx
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        eq(users.id, userId),
        inArray(users.role, ["SALES", "ADMIN", "MANAGER"]),
      ),
    )
    .for("update");
  if (!user) throw new Error("Invalid representative");
  const memberships = await tx
    .select({ id: salesTeams.id })
    .from(salesTeamMemberships)
    .innerJoin(salesTeams, eq(salesTeams.id, salesTeamMemberships.teamId))
    .where(
      and(
        eq(salesTeamMemberships.userId, userId),
        isNull(salesTeamMemberships.endedAt),
        eq(salesTeams.isActive, true),
      ),
    )
    .for("share");
  if (
    !memberships.length ||
    rows.some(
      (row) =>
        row.assignedTeamId &&
        !memberships.some((team) => team.id === row.assignedTeamId),
    )
  ) {
    throw new Error("Representative is outside the active sales team");
  }
  const [work] = await tx
    .select({ count: sql`count(*)::int` })
    .from(leads)
    .where(
      and(
        eq(leads.assignedToUserId, userId),
        inArray(leads.status, ACTIVE),
        isNull(leads.mergedIntoLeadId),
      ),
    );
  const added = rows.filter(
    (row) => row.assignedToUserId !== userId && ACTIVE.includes(row.status),
  );
  if (work.count + added.length > CAPACITY)
    throw new Error("Representative at capacity");
}
