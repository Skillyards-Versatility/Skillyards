import { getIstDate, isIstSunday } from "@/lib/ist.js";
import { processEodEmails } from "@/modules/eod/eodProcessor.js";

async function handler(req) {
  // Verify cron secret
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = req.headers.get("authorization");
  if (!cronSecret) {
    console.error("[EOD_CRON] CRON_SECRET is missing");
    return Response.json({ error: "Service unavailable" }, { status: 503 });
  }
  if (authHeader !== `Bearer ${cronSecret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Skip Sundays
  if (isIstSunday()) {
    return Response.json({ success: true, message: "Sunday — skipped" });
  }

  const today = getIstDate();
  const results = await processEodEmails(today);

  return Response.json(results);
}

// Disable body parsing for cron endpoint
export const runtime = "nodejs";

export async function GET(req) {
  return handler(req);
}

export async function POST(req) {
  return handler(req);
}
