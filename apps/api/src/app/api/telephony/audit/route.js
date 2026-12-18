import { canManageCalls, recordingForCall, requestCallAudit } from "@repo/db/call-recordings";
import { createProtectedRoute } from "@/lib/middleware";

export const POST = createProtectedRoute(async req => {
  const { followUpId } = await req.json().catch(() => null) || {};
  if (!await recordingForCall(followUpId)) {
    return Response.json({ success: false, message: "Recording not found" }, { status: 404 });
  }
  if (!await requestCallAudit(followUpId)) {
    return Response.json({ success: false, message: "Audit worker unavailable" }, { status: 503 });
  }
  return Response.json({ success: true, message: "Audit queued" }, { status: 202 });
}, { policy: async session => ({ authorized: await canManageCalls(session) }) });
