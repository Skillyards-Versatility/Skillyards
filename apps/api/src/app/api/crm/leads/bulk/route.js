import { db, leads, crmAuditEvents } from "@repo/db";
import { and, inArray, isNull, sql } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { canAccessCrm } from "@/modules/crm/crm.permissions";
import { VALID_STATUSES } from "@/modules/crm/crm.lead.service";
import { reserveOwner } from "@/modules/crm/crm.ownership";
import { success, error } from "@/utils/response";

async function postBulkLeadsHandler(req, { ctx }) {
  const body = await req.json().catch(() => null);
  const { action, leadIds, status, assignedToUserId, reason } = body || {};
  const uuid = value => typeof value === "string" &&
    /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(value);
  if (!Array.isArray(leadIds) || !leadIds.length || leadIds.length > 100 ||
      !leadIds.every(uuid) || new Set(leadIds).size !== leadIds.length ||
      !(action === "status" ? VALID_STATUSES.includes(status) :
        action === "assign" && uuid(assignedToUserId))) {
    return Response.json(error("Invalid selection or change"), { status: 400 });
  }

  try {
    const count = await db.transaction(async tx => {
      const selected = and(inArray(leads.id, leadIds), isNull(leads.mergedIntoLeadId));
      const rows = await tx.select().from(leads).where(selected).orderBy(leads.id).for("update");
      if (rows.length !== leadIds.length || rows.some(row => row.status === "converted")) {
        throw new Error("Selection contains a missing or converted lead");
      }
      if (action === "assign") await reserveOwner(tx, assignedToUserId, rows);
      const change = action === "status" ? { status } : { assignedToUserId };
      const updated = await tx.update(leads)
        .set({ ...change, updatedAt: new Date(), version: sql`${leads.version} + 1` })
        .where(selected).returning({ id: leads.id });
      if (updated.length !== rows.length) throw new Error("Selection changed");
      await tx.insert(crmAuditEvents).values(rows.map(row => ({
        actorUserId: ctx.session.userId,
        requestId: ctx.requestId,
        action: action === "status" ? "LEAD_STATUS_CHANGED" : "LEAD_REASSIGNED",
        entityType: "lead", entityId: row.id, reason: reason || "Bulk update",
        beforeSnapshot: { status: row.status, assignedToUserId: row.assignedToUserId },
        afterSnapshot: change,
      })));
      return updated.length;
    });
    return Response.json(success({ updatedCount: count }));
  } catch (err) {
    ctx.warn("CRM_BULK_CHANGE_REJECTED", { action });
    return Response.json(error("No leads changed. Check selection, membership and capacity."), { status: 409 });
  }
}

export const POST = createProtectedRoute(postBulkLeadsHandler, { policy: canAccessCrm });
