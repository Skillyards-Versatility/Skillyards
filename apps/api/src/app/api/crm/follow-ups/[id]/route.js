import { createProtectedRoute } from "@/lib/middleware";
import { canUseCrm } from "@/modules/crm/crm.permissions";
import { changeCallback } from "@/modules/crm/crm.followup.service";
import { success, error } from "@/utils/response";

async function patchFollowUpHandler(req, { ctx, params }) {
  const { id } = await params;
  try {
    const body = await req.json();
    const result = await changeCallback(id, body, ctx.session);
    return Response.json(success(result, "Callback updated"));
  } catch (err) {
    return Response.json(
      error(err.message || "Failed to update follow-up task"),
      { status: 400 }
    );
  }
}

export const PATCH = createProtectedRoute(patchFollowUpHandler, {
  policy: canUseCrm,
});
