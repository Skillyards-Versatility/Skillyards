import crypto from "crypto";

/**
 * In-memory registry for payment links created during runtime.
 * Persists link states across client queries and webhook callbacks.
 */
export const runtimePaymentLinks = new Map();

/**
 * Recent payment webhook event stream
 */
export const runtimePaymentEvents = [];

/**
 * Creates a Razorpay Payment Link.
 * If RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET are set, calls the official Razorpay v1 API.
 */
export async function createRazorpayPaymentLink({
  amount,
  purpose = "Course Tuition Fee",
  studentName,
  studentPhone,
  studentEmail,
  courseName,
  cohortName,
  installmentId,
  studentId,
  leadId,
  expiresInDays = 7,
}) {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  const numAmount = Number(amount);
  const amountInPaise = Math.round(numAmount * 100);

  const cleanPhone = (studentPhone || "").replace(/[^0-9]/g, "");
  const formattedPhone = cleanPhone.length === 10 ? `+91${cleanPhone}` : `+${cleanPhone}`;

  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString();

  // 1. If real Razorpay keys are configured in environment
  if (keyId && keySecret) {
    try {
      const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
      const payload = {
        amount: amountInPaise,
        currency: "INR",
        accept_partial: false,
        description: `${purpose} - ${courseName || "Skillyards"}`,
        customer: {
          name: studentName,
          contact: formattedPhone,
          email: studentEmail || "admissions@skillyards.com",
        },
        notify: {
          sms: true,
          email: Boolean(studentEmail),
        },
        reminder_enable: true,
        notes: {
          installmentId: installmentId || "",
          studentId: studentId || "",
          leadId: leadId || "",
          courseName: courseName || "",
          cohortName: cohortName || "",
        },
        callback_method: "get",
      };

      const res = await fetch("https://api.razorpay.com/v1/payment_links", {
        method: "POST",
        headers: {
          Authorization: authHeader,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data?.short_url) {
        const record = {
          id: data.id,
          short_url: data.short_url,
          amount: numAmount,
          currency: "INR",
          status: "created",
          purpose,
          studentName,
          studentPhone: formattedPhone,
          studentEmail,
          courseName,
          cohortName,
          installmentId,
          studentId,
          leadId,
          createdAt: new Date().toISOString(),
          expiresAt,
          isLiveRazorpay: true,
        };
        runtimePaymentLinks.set(data.id, record);
        return record;
      }
      throw new Error("Razorpay did not confirm payment link creation");
    } catch (err) {
      throw new Error("Payment link unavailable", { cause: err });
    }
  }
  throw new Error("Razorpay is not configured");
}

/**
 * Validates Razorpay Webhook Signature using HMAC-SHA256
 */
export function verifyRazorpayWebhookSignature({ bodyString, signature, secret }) {
  if (!secret || !/^[a-f0-9]{64}$/.test(signature)) return false;

  try {
    const expectedSignature = crypto
      .createHmac("sha256", secret)
      .update(bodyString)
      .digest("hex");
    return crypto.timingSafeEqual(
      Buffer.from(expectedSignature, "utf8"),
      Buffer.from(signature, "utf8")
    );
  } catch (err) {
    console.error("Webhook signature verification error:", err);
    return false;
  }
}
