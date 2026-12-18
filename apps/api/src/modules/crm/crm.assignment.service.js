import {
  findSalesTeamsWithMembers,
  findEligibleReps,
  getRepActiveLeadCount,
  getRepLastAssignedAt,
  findUnassignedLeads,
  findRepQueueLeads,
} from "./crm.assignment.repository";
import { findLeadById, updateLead, recordAuditEvent } from "./crm.lead.repository";

import { db, leads } from "@repo/db";
import { and, eq, isNull } from "drizzle-orm";
import { reserveOwner, ACTIVE, CAPACITY as DEFAULT_REP_CAPACITY } from "./crm.ownership";

async function takeLead(lead, userId, actorUserId) {
  return db.transaction(async tx => {
    const [current] = await tx.select().from(leads).where(and(
      eq(leads.id, lead.id), eq(leads.version, lead.version),
      isNull(leads.assignedToUserId), isNull(leads.mergedIntoLeadId)
    )).for("update");
    if (!current || !ACTIVE.includes(current.status)) throw new Error("Lead is no longer available");
    await reserveOwner(tx, userId, [current]);
    const updated = await updateLead(lead.id, { assignedToUserId: userId }, tx);
    await recordAuditEvent({
      actorUserId, action: actorUserId ? "LEAD_CLAIMED" : "LEAD_ASSIGNED",
      entityType: "lead", entityId: lead.id, afterSnapshot: { assignedToUserId: userId },
    }, tx);
    return updated;
  });
}

/**
 * Automated capacity-aware round-robin assignment engine
 */
export async function autoAssignLeadService(leadId, options = {}) {
  const lead = await findLeadById(leadId);
  if (!lead) {
    throw new Error("Lead not found for auto-assignment");
  }

  if (lead.assignedToUserId || !ACTIVE.includes(lead.status)) throw new Error("Lead is no longer available");
  const targetTeamId = lead.assignedTeamId;

  // Fetch eligible active reps
  const candidateReps = await findEligibleReps(targetTeamId);

  if (candidateReps.length === 0) {
    return {
      assigned: false,
      reason: "NO_ACTIVE_REPRESENTATIVES",
      unassigned: true,
    };
  }

  // Evaluate workload & capacity for each rep
  const repWorkloads = [];
  for (const rep of candidateReps) {
    const activeCount = await getRepActiveLeadCount(rep.id);
    const lastAssignedAt = await getRepLastAssignedAt(rep.id);
    const isAtCapacity = activeCount >= DEFAULT_REP_CAPACITY;

    repWorkloads.push({
      ...rep,
      activeCount,
      lastAssignedAt,
      isAtCapacity,
    });
  }

  // Filter reps with spare capacity
  const availableReps = repWorkloads.filter((r) => !r.isAtCapacity);

  if (availableReps.length === 0) {
    return {
      assigned: false,
      reason: "CAPACITY_EXHAUSTED",
      unassigned: true,
      totalRepsChecked: repWorkloads.length,
    };
  }

  // Sort strategy:
  // 1. Lowest active workload (workload-aware)
  // 2. Oldest assignment timestamp (least-recently-assigned round robin)
  // 3. Stable user ID (deterministic tie-break)
  availableReps.sort((a, b) => {
    if (a.activeCount !== b.activeCount) {
      return a.activeCount - b.activeCount;
    }
    if (a.lastAssignedAt.getTime() !== b.lastAssignedAt.getTime()) {
      return a.lastAssignedAt.getTime() - b.lastAssignedAt.getTime();
    }
    return a.id.localeCompare(b.id);
  });

  const chosenRep = availableReps[0];

  const updated = await takeLead(lead, chosenRep.id, null);

  return {
    assigned: true,
    rep: chosenRep,
    teamId: targetTeamId,
    lead: updated,
  };
}

export async function claimLeadService(leadId, repUserId) {
  const lead = await findLeadById(leadId);
  if (!lead) throw new Error("Lead not found");
  return takeLead(lead, repUserId, repUserId);
}

/**
 * Query unassigned queue or user's active call queue
 */
export async function getQueueService({
  type = "unassigned",
  userId = null,
  page = 1,
  limit = 50,
}) {
  const numLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);
  const numPage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (numPage - 1) * numLimit;

  if (type === "my_queue") {
    if (!userId) {
      throw new Error("User ID is required for personal call queue");
    }
    const result = await findRepQueueLeads(userId, { limit: numLimit, offset });
    return {
      type: "my_queue",
      items: result.leads,
      pagination: {
        total: result.total,
        page: numPage,
        limit: numLimit,
        totalPages: Math.ceil(result.total / numLimit),
      },
    };
  }

  // Default: unassigned queue
  const result = await findUnassignedLeads({ limit: numLimit, offset });
  return {
    type: "unassigned",
    items: result.leads,
    pagination: {
      total: result.total,
      page: numPage,
      limit: numLimit,
      totalPages: Math.ceil(result.total / numLimit),
    },
  };
}

/**
 * Get sales teams with member capacity status
 */
export async function getSalesTeamsService() {
  const teams = await findSalesTeamsWithMembers();

  for (const team of teams) {
    for (const member of team.members) {
      member.activeLeads = await getRepActiveLeadCount(member.userId);
      member.capacityLimit = DEFAULT_REP_CAPACITY;
      member.isAtCapacity = member.activeLeads >= DEFAULT_REP_CAPACITY;
    }
  }

  return teams;
}
