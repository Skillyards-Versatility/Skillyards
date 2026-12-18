import { db } from "@repo/db";
import { getIstDate } from "@/lib/ist";
import {
  findFollowUpTasks,
  updateCallback,
} from "./crm.followup.repository";
import { recordAuditEvent } from "./crm.lead.repository";

/**
 * Get prioritized follow-up tasks (Overdue, Due Today, Upcoming, Completed)
 */
export async function getFollowUpsService({ userId = null, filter = "all" } = {}) {
  const tasks = await findFollowUpTasks({ userId });

  const startOfToday = new Date(`${getIstDate()}T00:00:00+05:30`);
  const endOfToday = new Date(startOfToday.getTime() + 86400000 - 1);

  const overdue = [];
  const dueToday = [];
  const upcoming = [];
  const completed = [];

  for (const t of tasks) {
    const rawAnalysis = typeof t.analysis === "object" ? t.analysis : {};
    const callbackAtStr = rawAnalysis.callbackAt;
    if (!callbackAtStr) continue;

    const callbackAt = new Date(callbackAtStr);
    const taskStatus = rawAnalysis.status || "pending";

    const enrichedTask = {
      id: t.id,
      leadId: t.leadId,
      leadFullName: t.leadFullName || "Unnamed Prospect",
      leadPhone: t.leadPhone,
      leadEmail: t.leadNormalizedEmail,
      leadStatus: t.leadStatus || "follow_up",
      telecallerId: t.telecallerId,
      telecallerName: t.telecallerName || "Sales Rep",
      callbackAt: callbackAt.toISOString(),
      notes: rawAnalysis.notes || "",
      completionNotes: rawAnalysis.completionNotes || null,
      rescheduleReason: rawAnalysis.rescheduleReason || null,
      status: taskStatus,
      createdAt: t.createdAt,
    };

    if (taskStatus === "completed") {
      completed.push(enrichedTask);
    } else if (callbackAt < startOfToday) {
      overdue.push(enrichedTask);
    } else if (callbackAt <= endOfToday) {
      dueToday.push(enrichedTask);
    } else {
      upcoming.push(enrichedTask);
    }
  }

  // Sort: overdue oldest first (most urgent), due today nearest first, upcoming chronological
  overdue.sort((a, b) => new Date(a.callbackAt) - new Date(b.callbackAt));
  dueToday.sort((a, b) => new Date(a.callbackAt) - new Date(b.callbackAt));
  upcoming.sort((a, b) => new Date(a.callbackAt) - new Date(b.callbackAt));
  completed.sort((a, b) => new Date(b.callbackAt) - new Date(a.callbackAt));

  return {
    counts: {
      overdue: overdue.length,
      dueToday: dueToday.length,
      upcoming: upcoming.length,
      completed: completed.length,
      totalActive: overdue.length + dueToday.length + upcoming.length,
    },
    overdue,
    dueToday,
    upcoming,
    completed,
  };
}

export async function changeCallback(id, body, session) {
  const complete = body.action === "complete";
  const { newCallbackAt, completionNotes = "", reason = "" } = body;
  if (!complete && (body.action !== "reschedule" || !/(Z|[+-]\d{2}:\d{2})$/.test(newCallbackAt)
    || !Number.isFinite(Date.parse(newCallbackAt)))) throw new Error("Invalid callback change");
  const now = new Date().toISOString();
  const changes = complete ? { status: "completed", completedAt: now, completionNotes }
    : { status: "pending", callbackAt: new Date(newCallbackAt).toISOString(),
        rescheduledAt: now, rescheduleReason: reason };
  return db.transaction(async tx => {
    const updated = await updateCallback(tx, id, changes, session.scopedToUser ? session.userId : null);
    await recordAuditEvent({
      actorUserId: session.userId,
      action: complete ? "FOLLOW_UP_COMPLETED" : "FOLLOW_UP_RESCHEDULED",
      entityType: updated.leadId ? "lead" : "follow_up", entityId: updated.leadId || id,
      reason: complete ? completionNotes : reason, afterSnapshot: { followUpId: id, ...changes },
    }, tx);
    return updated;
  });
}
