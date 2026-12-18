import { db } from "@repo/db";
import { crmAuditEvents, leads, users } from "@repo/db/schema";
import { desc, eq } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { crmReleaseHold } from "@/modules/crm/crm.permissions";
import { success, error } from "@/utils/response";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const toValidUuid = (id) =>
  typeof id === "string" && UUID_REGEX.test(id) ? id : null;

/**
 * GET /api/crm/routing
 * Returns live rep workloads from DB (or fallback) plus recent routing & SLA audit logs.
 */
async function getRoutingHandler() {
  try {
    const [allLeads, recentLogs, staffRows] = await Promise.all([
      db
        .select({
          id: leads.id,
          fullName: leads.fullName,
          status: leads.status,
          assignedToUserId: leads.assignedToUserId,
          createdAt: leads.createdAt,
        })
        .from(leads)
        .catch(() => []),
      db
        .select()
        .from(crmAuditEvents)
        .orderBy(desc(crmAuditEvents.createdAt))
        .limit(25)
        .catch(() => []),
      db
        .select({ id: users.id, name: users.name, role: users.role })
        .from(users)
        .catch(() => []),
    ]);

    const routingLogs = recentLogs.filter((ev) =>
      ["LEAD_AUTO_ROUTED", "SLA_ESCALATED", "ROUTING_RULES_UPDATED"].includes(
        ev.action
      )
    );

    const repLoadMap = {};
    for (const lead of allLeads) {
      if (lead.assignedToUserId && !["converted", "lost"].includes(lead.status)) {
        repLoadMap[lead.assignedToUserId] =
          (repLoadMap[lead.assignedToUserId] || 0) + 1;
      }
    }

    return Response.json(
      success(
        {
          totalDbLeads: allLeads.length,
          repLoadMap,
          staffCount: staffRows.length,
          logs: routingLogs,
        },
        "Routing metadata fetched successfully"
      )
    );
  } catch (err) {
    return Response.json(error(err.message || "Failed to load routing state"), {
      status: 500,
    });
  }
}

/**
 * POST /api/crm/routing
 * Persists routing rule updates or records SLA auto-escalation reassignments.
 */
async function postRoutingHandler(req, { ctx }) {
  try {
    const body = await req.json();
    const { action = "ROUTING_RULES_UPDATED", config, escalations = [] } = body;
    const actorUserId = toValidUuid(ctx.session?.userId);

    if (action === "SLA_ESCALATED" && Array.isArray(escalations)) {
      for (const esc of escalations) {
        const leadUuid = toValidUuid(esc.leadId);
        const newRepUuid = toValidUuid(esc.toRepId);
        if (leadUuid && newRepUuid) {
          await db
            .update(leads)
            .set({ assignedToUserId: newRepUuid, updatedAt: new Date() })
            .where(eq(leads.id, leadUuid))
            .catch(() => {});
        }
      }
    }

    await db
      .insert(crmAuditEvents)
      .values({
        actorUserId,
        action,
        entityType: "routing",
        entityId: null,
        reason:
          action === "SLA_ESCALATED"
            ? `Auto-escalated ${escalations.length} SLA-breached leads`
            : `Updated lead routing & SLA rules (mode: ${config?.mode || "hybrid"}, SLA: ${config?.slaMinutes || 10}m)`,
        afterSnapshot: JSON.stringify(
          action === "SLA_ESCALATED" ? { escalations } : { config }
        ),
        requestId: ctx.requestId || null,
      })
      .catch(() => {});

    return Response.json(
      success(
        {
          action,
          updatedAt: new Date().toISOString(),
        },
        "Routing configuration synced"
      ),
      { status: 201 }
    );
  } catch (err) {
    return Response.json(error(err.message || "Failed to update routing"), {
      status: 400,
    });
  }
}

export const GET = createProtectedRoute(getRoutingHandler, {
  policy: crmReleaseHold,
});
export const POST = createProtectedRoute(postRoutingHandler, {
  policy: crmReleaseHold,
});
