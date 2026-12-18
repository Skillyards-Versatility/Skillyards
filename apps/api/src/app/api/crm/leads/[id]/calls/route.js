import { createProtectedRoute } from "@/lib/middleware";
import { canUseCrm } from "@/modules/crm/crm.permissions";
import { logLeadCallService } from "@/modules/crm/crm.lead.service";
import { success, error } from "@/utils/response";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function postCallHandler(req, { ctx, params }) {
  const { id } = await params;
  try {
    const body = await req.json();

    if (!UUID_REGEX.test(id)) {
      return Response.json(error("Invalid lead ID"), { status: 400 });
    }

    const result = await logLeadCallService(
      id,
      body,
      ctx.session?.userId,
      ctx.requestId,
      ctx.session.scopedToUser ? ctx.session.userId : undefined
    );
    return Response.json(success(result, "Call logged successfully"), {
      status: 201,
    });
  } catch (err) {
    return Response.json(error(err.message || "Failed to log call"), {
      status: 400,
    });
  }
}

export const POST = createProtectedRoute(postCallHandler, {
  policy: canUseCrm,
});
