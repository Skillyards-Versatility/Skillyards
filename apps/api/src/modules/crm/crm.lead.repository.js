import { db } from "@repo/db";
import {
  leads,
  users,
  salesTeams,
  crmAuditEvents,
  enquiries,
  followUps,
} from "@repo/db/schema";
import { eq, desc, and, or, ilike, sql, isNull } from "drizzle-orm";

// During the 0028 rollout either course column may be absent. PostgreSQL
// resolves missing JSON keys to null without referencing a missing column.
const course = sql`coalesce(
  to_jsonb(${leads})->>'enquiry_course',
  nullif(to_jsonb(${leads})->>'program_interest', 'not_specified')
)`;

// Check each link independently. Never infer ownership from a phone number.
const hasLeadLink = (table) => sql`exists (
  select 1 from pg_catalog.pg_attribute
  where attrelid = to_regclass(${table}) and attname = 'lead_id' and not attisdropped
)`;

export async function findLeads({
  status,
  assignedToUserId,
  search,
  limit = 20,
  offset = 0,
} = {}) {
  const conditions = [isNull(leads.mergedIntoLeadId)];

  if (status) {
    // Older lead_status enums reject newer stage labels before filtering.
    conditions.push(eq(sql`${leads.status}::text`, status));
  }

  if (assignedToUserId) {
    conditions.push(eq(leads.assignedToUserId, assignedToUserId));
  }

  if (search) {
    const pattern = `%${search}%`;
    conditions.push(
      or(
        ilike(leads.fullName, pattern),
        ilike(leads.normalizedEmail, pattern),
        ilike(leads.normalizedPhone, pattern)
      )
    );
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const data = await db
    .select({
      id: leads.id,
      fullName: leads.fullName,
      enquiryCourse: course,
      normalizedPhone: leads.normalizedPhone,
      normalizedEmail: leads.normalizedEmail,
      status: leads.status,
      assignedToUserId: leads.assignedToUserId,
      assignedToUserName: users.name,
      assignedTeamId: leads.assignedTeamId,
      assignedTeamName: salesTeams.name,
      version: leads.version,
      createdAt: leads.createdAt,
      updatedAt: leads.updatedAt,
    })
    .from(leads)
    .leftJoin(users, eq(leads.assignedToUserId, users.id))
    .leftJoin(salesTeams, eq(leads.assignedTeamId, salesTeams.id))
    .where(whereClause)
    .orderBy(desc(leads.createdAt), desc(leads.id))
    .limit(limit)
    .offset(offset);

  const [totalRes] = await db
    .select({ count: sql`count(*)::int` })
    .from(leads)
    .where(whereClause);

  return {
    leads: data,
    total: totalRes?.count || 0,
    limit,
    offset,
  };
}

export async function findLeadById(id, connection = db, ownerId) {
  const [lead] = await connection
    .select({
      id: leads.id,
      fullName: leads.fullName,
      enquiryCourse: course,
      callsLinked: hasLeadLink("follow_ups"),
      counsellingLinked: hasLeadLink("counselling_sessions"),
      normalizedPhone: leads.normalizedPhone,
      normalizedEmail: leads.normalizedEmail,
      status: leads.status,
      assignedToUserId: leads.assignedToUserId,
      assignedToUserName: users.name,
      assignedTeamId: leads.assignedTeamId,
      assignedTeamName: salesTeams.name,
      convertedStudentId: leads.convertedStudentId,
      convertedAt: leads.convertedAt,
      version: leads.version,
      createdAt: leads.createdAt,
      updatedAt: leads.updatedAt,
    })
    .from(leads)
    .leftJoin(users, eq(leads.assignedToUserId, users.id))
    .leftJoin(salesTeams, eq(leads.assignedTeamId, salesTeams.id))
    .where(and(eq(leads.id, id), isNull(leads.mergedIntoLeadId),
      ownerId ? eq(leads.assignedToUserId, ownerId) : undefined));

  return lead || null;
}

export async function insertLead(leadData, connection = db) {
  const [created] = await connection
    .insert(leads)
    .values({
      fullName: leadData.fullName,
      enquiryCourse: leadData.enquiryCourse,
      normalizedPhone: leadData.normalizedPhone,
      normalizedEmail: leadData.normalizedEmail,
      status: leadData.status || "new",
      assignedToUserId: leadData.assignedToUserId || null,
      assignedTeamId: leadData.assignedTeamId || null,
    })
    .returning();

  return created;
}

export async function updateLead(id, updateData, connection = db) {
  const [updated] = await connection
    .update(leads)
    .set({
      ...updateData,
      updatedAt: new Date(),
      version: sql`${leads.version} + 1`,
    })
    .where(eq(leads.id, id))
    .returning();

  return updated;
}

export async function recordAuditEvent({
  actorUserId,
  action,
  entityType,
  entityId,
  reason,
  beforeSnapshot,
  afterSnapshot,
  requestId,
}, connection = db) {
  try {
    await connection.insert(crmAuditEvents).values({
      actorUserId: actorUserId || null,
      action,
      entityType,
      entityId,
      reason: reason || null,
      beforeSnapshot: beforeSnapshot ?? null,
      afterSnapshot: afterSnapshot ?? null,
      requestId: requestId || null,
    });
  } catch (err) {
    if (connection !== db) throw err;
    console.error("Failed to insert CRM audit event:", err);
  }
}

export async function findEnquiriesForLead(leadId) {
  return await db
    .select({
      id: enquiries.id,
      firstName: enquiries.firstName,
      lastName: enquiries.lastName,
      email: enquiries.email,
      phone: enquiries.phone,
      message: enquiries.message,
      status: enquiries.status,
      processingStatus: enquiries.processingStatus,
      createdAt: enquiries.createdAt,
    })
    .from(enquiries)
    .where(and(eq(enquiries.leadId, leadId), eq(enquiries.processingStatus, "associated")))
    .orderBy(desc(enquiries.createdAt));
}

export async function findAuditEventsForLead(leadId) {
  return await db
    .select({
      id: crmAuditEvents.id,
      action: crmAuditEvents.action,
      entityType: crmAuditEvents.entityType,
      entityId: crmAuditEvents.entityId,
      actorUserId: crmAuditEvents.actorUserId,
      actorName: users.name,
      reason: crmAuditEvents.reason,
      beforeSnapshot: crmAuditEvents.beforeSnapshot,
      afterSnapshot: crmAuditEvents.afterSnapshot,
      createdAt: crmAuditEvents.createdAt,
    })
    .from(crmAuditEvents)
    .leftJoin(users, eq(crmAuditEvents.actorUserId, users.id))
    .where(
      and(
        eq(crmAuditEvents.entityType, "lead"),
        eq(crmAuditEvents.entityId, leadId)
      )
    )
    .orderBy(desc(crmAuditEvents.createdAt));
}

export async function findCallLogsForLead(leadId) {
  return await db
    .select({
      id: followUps.id,
      leadPhone: followUps.leadPhone,
      telecallerId: followUps.telecallerId,
      telecallerName: users.name,
      duration: followUps.duration,
      outcome: followUps.outcome,
      type: followUps.type,
      notes: followUps.analysis,
      contactedAt: followUps.contactedAt,
      createdAt: followUps.createdAt,
    })
    .from(followUps)
    .leftJoin(users, eq(followUps.telecallerId, users.id))
    .where(eq(followUps.leadId, leadId))
    .orderBy(desc(followUps.contactedAt));
}

export async function insertCallLogRecord({
  leadId,
  leadPhone,
  telecallerId,
  duration = 60,
  outcome = "reached",
  notes = "",
  callbackAt = null,
}, connection = db) {
  const [created] = await connection
    .insert(followUps)
    .values({
      leadId,
      leadPhone,
      telecallerId,
      duration,
      outcome,
      type: "call",
      contactedAt: new Date(),
      analysis: {
        notes,
        callbackAt: callbackAt ? new Date(callbackAt).toISOString() : null,
      },
    })
    .returning();

  return created;
}

export async function findAssignableStaff() {
  return await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      team: users.team,
    })
    .from(users)
    .orderBy(users.name);
}
