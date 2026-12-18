import { db } from "@repo/db";
import { followUps, users, leads } from "@repo/db/schema";
import { eq, desc, sql, and, isNull } from "drizzle-orm";

/**
 * Find all follow-up tasks with callback schedules, enriched with lead and telecaller info
 */
export async function findFollowUpTasks({ userId = null } = {}) {
  const conditions = [
    sql`jsonb_extract_path_text(${followUps.analysis}, 'callbackAt') IS NOT NULL`,
  ];

  if (userId) {
    conditions.push(eq(followUps.telecallerId, userId), eq(leads.assignedToUserId, userId), isNull(leads.mergedIntoLeadId));
  }

  const rows = await db
    .select({
      id: followUps.id,
      leadPhone: followUps.leadPhone,
      telecallerId: followUps.telecallerId,
      telecallerName: users.name,
      telecallerEmail: users.email,
      duration: followUps.duration,
      outcome: followUps.outcome,
      contactedAt: followUps.contactedAt,
      analysis: followUps.analysis,
      createdAt: followUps.createdAt,
      // Lead info
      leadId: leads.id,
      leadFullName: leads.fullName,
      leadStatus: leads.status,
      leadNormalizedEmail: leads.normalizedEmail,
    })
    .from(followUps)
    .leftJoin(users, eq(followUps.telecallerId, users.id))
    .leftJoin(leads, eq(followUps.leadId, leads.id))
    .where(and(...conditions))
    .orderBy(desc(followUps.createdAt));

  return rows;
}

// Keep task ownership and lead ownership stable until the audit commits.
export async function updateCallback(tx, id, changes, ownerId) {
  const [task] = await tx.select().from(followUps).where(eq(followUps.id, id)).for("update");
  if (!task?.analysis?.callbackAt) throw new Error("Callback not found");
  if (ownerId) {
    if (task.telecallerId !== ownerId || !task.leadId) throw new Error("Callback not found");
    const [lead] = await tx.select({ id: leads.id }).from(leads).where(and(
      eq(leads.id, task.leadId), eq(leads.assignedToUserId, ownerId), isNull(leads.mergedIntoLeadId)
    )).for("share");
    if (!lead) throw new Error("Callback not found");
  }
  if (task.analysis.status === "completed") throw new Error("Callback already completed");
  const [updated] = await tx.update(followUps).set({
    analysis: { ...task.analysis, ...changes, updatedAt: new Date().toISOString() },
  }).where(eq(followUps.id, id)).returning({
    id: followUps.id, leadId: followUps.leadId, analysis: followUps.analysis,
  });
  return updated;
}
