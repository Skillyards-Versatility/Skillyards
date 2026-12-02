import { db } from "@repo/db";
import { validateUpdateBatch } from "@/modules/batches/batches.schema";
import { updateBatch } from "@/modules/batches/batches.service";
import { createProtectedRoute } from "@/lib/middleware";
import { canAccessStudent } from "@/lib/permissions";

async function patchHandler(req, { context, ctx }) {
  if (!["ADMIN", "MANAGER"].includes(ctx.session.role)) {
    return Response.json(
      { error: "Admin or Manager access required" },
      { status: 403 },
    );
  }

  const { id: batchId } = await context.params;
  const body = await req.json();
  const result = validateUpdateBatch(body);

  if (!result.success) {
    ctx.warn("BATCH_UPDATE_VALIDATION_FAILURE", {
      errors: result.error.flatten(),
    });
    return Response.json({ error: result.error.flatten() }, { status: 400 });
  }

  const updated = await updateBatch(db, batchId, result.data);
  if (!updated) {
    return Response.json({ error: "Batch not found" }, { status: 404 });
  }

  ctx.log("BATCH_UPDATED", { batchId, status: updated.status });
  return Response.json(updated);
}

export const PATCH = createProtectedRoute(patchHandler, {
  policy: canAccessStudent,
});
