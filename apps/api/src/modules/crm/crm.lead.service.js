import { reserveOwner } from "./crm.ownership";
import { db, leads } from "@repo/db";
import { eq } from "drizzle-orm";
import {
  findLeads,
  findLeadById,
  insertLead,
  updateLead,
  recordAuditEvent,
  findEnquiriesForLead,
  findAuditEventsForLead,
  findCallLogsForLead,
  insertCallLogRecord,
  findAssignableStaff,
} from "./crm.lead.repository";
import { normalizePhone, normalizeEmail } from "@/utils/normalization";

export const VALID_STATUSES = [
  "new",
  "contacted",
  "follow_up",
  "counselling_scheduled",
  "counselled",
  "qualified",
  "cold",
  "lost",
];

export async function getLeadsService({ query = {}, userScope = {} }) {
  const { status, search, page = 1, limit = 20 } = query;
  const numLimit = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  const numPage = Math.max(parseInt(page, 10) || 1, 1);
  const offset = (numPage - 1) * numLimit;

  // If user is restricted to own leads (e.g., standard BDA)
  const assignedToUserId = userScope.scopedToUser ? userScope.userId : undefined;

  const result = await findLeads({
    status,
    assignedToUserId,
    search,
    limit: numLimit,
    offset,
  });

  return {
    items: result.leads,
    pagination: {
      total: result.total,
      page: numPage,
      limit: numLimit,
      totalPages: Math.ceil(result.total / numLimit),
    },
  };
}

export async function getLeadByIdService(id, scope) {
  const lead = await findLeadById(id, db, scope.scopedToUser ? scope.userId : undefined);
  if (!lead) {
    throw new Error("Lead not found");
  }

  const linkedEnquiries = await findEnquiriesForLead(lead.id);
  const auditEvents = await findAuditEventsForLead(lead.id);
  const callLogs = lead.callsLinked ? await findCallLogsForLead(lead.id) : [];
  const { findCounsellingSessionsForLead } = await import("./crm.counselling.repository");
  const counsellingSessions = lead.counsellingLinked ? await findCounsellingSessionsForLead(lead.id) : [];

  // Build unified chronological timeline
  const timeline = [];

  // 1. Audit events
  for (const ev of auditEvents) {
    if (ev.action === "CALL_LOGGED") continue; // will be shown via callLogs to avoid duplication
    
    let type = "audit";
    let title = ev.action.replace(/_/g, " ");
    let notes = ev.reason || "";

    if (ev.action === "LEAD_STATUS_CHANGED") {
      type = "status_change";
      title = `Status changed to ${ev.afterSnapshot?.status || "updated"}`;
    } else if (ev.action === "LEAD_CREATED") {
      title = "Lead created";
    } else if (ev.action === "OUTREACH_SENT") {
      const channel = ev.afterSnapshot?.channel || "whatsapp";
      type = `outreach_${channel}`;
      title = `${channel.toUpperCase()} Outreach: ${ev.afterSnapshot?.templateTitle || "Direct Message"}`;
      notes = ev.afterSnapshot?.messageSnippet || ev.reason || "";
    } else if (ev.action === "STUDENT_ENROLLED") {
      type = "student_enrolled";
      title = `Student Enrolled: ${ev.afterSnapshot?.courseName || "Program"}`;
      notes = ev.reason || "";
    } else if (ev.action === "LEAD_REASSIGNED") {
      type = "status_change";
      title = "Lead Reassigned";
    } else if (ev.action === "CADENCE_ENROLLED") {
      type = "cadence";
      title = `Enrolled in Nurturing Cadence: ${ev.afterSnapshot?.cadenceName || "Sequence"}`;
      notes = ev.reason || "";
    } else if (ev.action === "CADENCE_STEP_DISPATCHED") {
      type = "cadence_step";
      title = `Cadence Step Dispatched: ${ev.afterSnapshot?.stepTitle || "Automated Action"}`;
      notes = ev.reason || "";
    } else if (ev.action === "INSTALLMENT_COLLECTED") {
      type = "payment";
      title = `Installment Fee Collected: ₹${Number(ev.afterSnapshot?.amountCollected || 0).toLocaleString("en-IN")}`;
      notes = `Receipt: ${ev.afterSnapshot?.receiptNo || "N/A"} • Mode: ${(ev.afterSnapshot?.paymentMode || "direct").toUpperCase()} • Ref: ${ev.afterSnapshot?.transactionRef || "N/A"}`;
    } else if (ev.action === "INSTALLMENT_REMINDER_SENT") {
      type = "reminder";
      title = `Payment Reminder Dispatched (${(ev.afterSnapshot?.channel || "WhatsApp").toUpperCase()})`;
      notes = `Due: ₹${Number(ev.afterSnapshot?.amountDue || 0).toLocaleString("en-IN")} • Due Date: ${ev.afterSnapshot?.dueDate || "Soon"}`;
    }

    timeline.push({
      id: `audit-${ev.id}`,
      type,
      action: ev.action,
      title,
      actorName: ev.actorName || "System",
      reason: ev.reason,
      notes,
      beforeSnapshot: ev.beforeSnapshot,
      afterSnapshot: ev.afterSnapshot,
      timestamp: ev.createdAt,
    });
  }

  // 2. Call logs
  for (const call of callLogs) {
    timeline.push({
      id: `call-${call.id}`,
      type: "call",
      title: `Call logged: ${call.outcome.replace(/_/g, " ")}`,
      actorName: call.telecallerName || "Sales Rep",
      outcome: call.outcome,
      duration: call.duration,
      notes: typeof call.notes === "object" ? call.notes?.notes || "" : call.notes || "",
      callbackAt: typeof call.notes === "object" ? call.notes?.callbackAt : null,
      timestamp: call.contactedAt || call.createdAt,
    });
  }

  // 3. Enquiry submissions
  for (const enq of linkedEnquiries) {
    timeline.push({
      id: `enquiry-${enq.id}`,
      type: "enquiry",
      title: "Website Enquiry Submitted",
      actorName: `${enq.firstName} ${enq.lastName || ""}`.trim(),
      message: enq.message,
      submittedEmail: enq.email,
      submittedPhone: enq.phone,
      timestamp: enq.createdAt,
    });
  }

  // 4. Counselling sessions
  for (const cs of counsellingSessions) {
    timeline.push({
      id: `counselling-${cs.id}`,
      type: "counselling",
      title: `Counselling Session: ${cs.outcome.replace(/_/g, " ")}`,
      actorName: cs.counselorName || "Counsellor",
      outcome: cs.outcome,
      source: cs.source,
      notes: cs.notes || "",
      courseInterest: cs.courseInterest,
      sessionDate: cs.sessionDate,
      timestamp: cs.sessionDate ? new Date(cs.sessionDate).toISOString() : cs.createdAt,
    });
  }

  // Sort descending by timestamp
  timeline.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return {
    ...lead,
    enquiries: linkedEnquiries,
    counsellingSessions,
    timeline,
  };
}

export async function logLeadCallService(leadId, callData, telecallerId, requestId, ownerId) {
  return db.transaction(async (tx) => {
    await tx.select({ id: leads.id }).from(leads).where(eq(leads.id, leadId)).for("update");
    const lead = await findLeadById(leadId, tx, ownerId);
    if (!lead) {
      throw new Error("Lead not found");
    }

    const { outcome = "reached", duration = 60, notes = "", callbackAt } = callData;

    if (!lead.normalizedPhone) throw new Error("A phone number is required to log a call");
    if (!Number.isInteger(duration) || duration < 0) throw new Error("Invalid call duration");
    if (!["reached", "not_reached", "interested", "not_interested", "busy", "switched_off", "callback_requested"].includes(outcome)) {
      throw new Error("Invalid call outcome");
    }
    if (outcome === "callback_requested" && !callbackAt) throw new Error("Callback time required");
    if (callbackAt && (!/(Z|[+-]\d{2}:\d{2})$/.test(callbackAt) || !Number.isFinite(Date.parse(callbackAt)))) {
      throw new Error("Callback time requires an explicit time zone");
    }

    const callRecord = await insertCallLogRecord({
      leadId,
      leadPhone: lead.normalizedPhone,
      telecallerId,
      duration,
      outcome,
      notes,
      callbackAt,
    }, tx);

    // Optionally advance status if lead was new
    let newStatus = undefined;
    if (outcome === "callback_requested" && !["converted", "lost"].includes(lead.status)) {
      newStatus = "follow_up";
    } else if (lead.status === "new" && ["reached", "interested", "not_interested"].includes(outcome)) {
      newStatus = "contacted";
    }

    if (newStatus && newStatus !== lead.status) {
      await updateLead(leadId, { status: newStatus }, tx);
    }

    await recordAuditEvent({
      actorUserId: telecallerId,
      action: "CALL_LOGGED",
      entityType: "lead",
      entityId: leadId,
      reason: notes || `Call outcome: ${outcome}`,
      afterSnapshot: {
        callId: callRecord.id,
        outcome,
        duration,
        notes,
        callbackAt,
        newStatus,
      },
      requestId,
    }, tx);

    return {
      call: callRecord,
      updatedStatus: newStatus || lead.status,
    };
  });
}

export async function getAssignableStaffService() {
  return await findAssignableStaff();
}

export async function createLeadService(payload, actorUserId, requestId) {
  return db.transaction(async (tx) => {
    const fullName = payload.fullName?.trim() || payload.name?.trim();
    if (!fullName) {
      throw new Error("Lead full name is required");
    }

    const normalizedPhone = normalizePhone(payload.phone || payload.normalizedPhone);
    const normalizedEmail = normalizeEmail(payload.email || payload.normalizedEmail);

    if (!normalizedPhone && !normalizedEmail) {
      throw new Error("At least one valid phone or email is required");
    }

    if (payload.status && !VALID_STATUSES.includes(payload.status)) throw new Error("Invalid lead status");
    if (payload.assignedToUserId) await reserveOwner(tx, payload.assignedToUserId, [{
      assignedTeamId: payload.assignedTeamId, status: payload.status || "new",
    }]);
    const created = await insertLead({
      enquiryCourse: payload.enquiryCourse || null,
      fullName,
      normalizedPhone,
      normalizedEmail,
      status: payload.status || "new",
      assignedToUserId: payload.assignedToUserId || null,
      assignedTeamId: payload.assignedTeamId || null,
    }, tx);

    await recordAuditEvent({
      actorUserId,
      action: "LEAD_CREATED",
      entityType: "lead",
      entityId: created.id,
      afterSnapshot: created,
      requestId,
    }, tx);

    return created;
  });
}

export async function updateLeadService(id, payload, actorUserId, requestId) {
  return db.transaction(async (tx) => {
    await tx.select({ id: leads.id }).from(leads).where(eq(leads.id, id)).for("update");
    const existing = await findLeadById(id, tx);
    if (!existing) {
      throw new Error("Lead not found");
    }

    if (existing.status === "converted") throw new Error("Enrolment is managed in Admin");
    const updates = {};

    if (payload.fullName) {
      updates.fullName = payload.fullName.trim();
    }
    if (payload.phone) {
      updates.normalizedPhone = normalizePhone(payload.phone);
    }
    if (payload.email) {
      updates.normalizedEmail = normalizeEmail(payload.email);
    }
    if (payload.status) {
      if (!VALID_STATUSES.includes(payload.status)) {
        throw new Error(`Invalid status: ${payload.status}`);
      }
      updates.status = payload.status;
    }
    if (payload.assignedToUserId !== undefined) {
      updates.assignedToUserId = payload.assignedToUserId;
    }
    if (payload.assignedTeamId !== undefined) {
      updates.assignedTeamId = payload.assignedTeamId;
    }

    const ownerId = updates.assignedToUserId === undefined ? existing.assignedToUserId : updates.assignedToUserId;
    if (ownerId && (payload.assignedToUserId !== undefined || payload.assignedTeamId !== undefined)) {
      await reserveOwner(tx, ownerId, [{ ...existing, ...updates, assignedToUserId: existing.assignedToUserId }]);
    }
    const updated = await updateLead(id, updates, tx);

    await recordAuditEvent({
      actorUserId,
      action: payload.status && payload.status !== existing.status ? "LEAD_STATUS_CHANGED" : "LEAD_UPDATED",
      entityType: "lead",
      entityId: id,
      reason: payload.reason || "Manual update from CRM",
      beforeSnapshot: existing,
      afterSnapshot: updated,
      requestId,
    }, tx);

    return updated;
  });
}
