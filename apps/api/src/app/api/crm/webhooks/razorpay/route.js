import { verifyRazorpayWebhookSignature } from "@/lib/razorpay";

// Do not acknowledge or post funds until durable payment intents and
// idempotent allocation against the Admin ledger are available.
export async function POST(req) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (secret && !verifyRazorpayWebhookSignature({
    bodyString: await req.text(),
    signature: req.headers.get("x-razorpay-signature"),
    secret,
  })) {
    return Response.json({ error: "Invalid signature" }, { status: 400 });
  }
  return Response.json({ error: "CRM payment processing unavailable" }, { status: 503 });
}
