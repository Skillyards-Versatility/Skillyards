import { createProtectedRoute } from "@/lib/middleware";
import { canAccessCrm } from "@/modules/crm/crm.permissions";
import { createLeadService } from "@/modules/crm/crm.lead.service";
import { normalizePhone, normalizeEmail } from "@/utils/normalization";
import { db } from "@repo/db";
import { leads } from "@repo/db/schema";
import { success, error } from "@/utils/response";

const MAX_IMPORT_BATCH = 500;
const ALLOWED_STATUSES = new Set([
  "new",
  "contacted",
  "follow_up",
  "qualified",
  "enrolled",
  "lost",
]);

async function importLeadsHandler(req, { ctx }) {
  try {
    const body = await req.json();
    const rows = Array.isArray(body?.leads) ? body.leads : [];
    const skipDuplicates = body?.skipDuplicates !== false;

    if (rows.length === 0) {
      return Response.json(error("No leads rows provided for import"), {
        status: 400,
      });
    }

    if (rows.length > MAX_IMPORT_BATCH) {
      return Response.json(
        error(`Batch size exceeds limit of ${MAX_IMPORT_BATCH} rows per import`),
        { status: 400 }
      );
    }

    const existingPhoneSet = new Set();
    const existingEmailSet = new Set();

    if (skipDuplicates) {
      const existing = await db
        .select({
          normalizedPhone: leads.normalizedPhone,
          normalizedEmail: leads.normalizedEmail,
        })
        .from(leads);

      for (const item of existing) {
        if (item.normalizedPhone) existingPhoneSet.add(item.normalizedPhone);
        if (item.normalizedEmail) existingEmailSet.add(item.normalizedEmail);
      }
    }

    const importedLeads = [];
    const rowErrors = [];
    let skippedCount = 0;

    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i] || {};
      const rowNum = i + 1;

      const phone = normalizePhone(raw.phone || raw.normalizedPhone || "");
      const email = normalizeEmail(raw.email || raw.normalizedEmail || "");
      const fullName = String(raw.fullName || raw.name || "").trim();

      if (!fullName || (!phone && !email)) {
        rowErrors.push({
          row: rowNum,
          reason: !fullName
            ? "Full Name is required"
            : "Valid Phone or Email is required",
        });
        continue;
      }

      if (
        skipDuplicates &&
        ((phone && existingPhoneSet.has(phone)) ||
          (email && existingEmailSet.has(email)))
      ) {
        skippedCount++;
        continue;
      }

      const rawStatus = String(raw.status || "new")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, "_");
      const status = ALLOWED_STATUSES.has(rawStatus) ? rawStatus : "new";

      try {
        const created = await createLeadService(
          {
            fullName,
            phone,
            email,
            status,
            assignedToUserId: raw.assignedToUserId || null,
          },
          ctx.session?.userId,
          ctx.requestId
        );
        importedLeads.push(created);
        if (phone) existingPhoneSet.add(phone);
        if (email) existingEmailSet.add(email);
      } catch (rowErr) {
        rowErrors.push({
          row: rowNum,
          reason: rowErr.message || "Insert failed",
        });
      }
    }

    return Response.json(
      success(
        {
          importedCount: importedLeads.length,
          skippedCount,
          failedCount: rowErrors.length,
          importedLeads,
          errors: rowErrors,
        },
        `Imported ${importedLeads.length} leads`
      ),
      { status: 201 }
    );
  } catch (err) {
    ctx.error("CRM_IMPORT_LEADS_FAILED", { error: err.message });
    return Response.json(error(err.message || "Bulk import failed"), {
      status: 500,
    });
  }
}

export const POST = createProtectedRoute(importLeadsHandler, {
  policy: canAccessCrm,
});
