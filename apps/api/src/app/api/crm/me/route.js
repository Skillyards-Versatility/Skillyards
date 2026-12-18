import { createProtectedRoute } from "@/lib/middleware";
import { canUseCrm } from "@/modules/crm/crm.permissions";
import { success } from "@/utils/response";

export const GET = createProtectedRoute(async (req, { ctx }) => {
  const { user, crmRoles } = ctx.session;
  return Response.json(success({ user, crmRoles }, "CRM session retrieved"), {
    headers: { "Cache-Control": "private, no-store" },
  });
}, { policy: canUseCrm });
