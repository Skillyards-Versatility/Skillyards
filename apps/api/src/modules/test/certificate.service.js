import { getResend } from "../notifications/resend.client";
import {
  certificateTemplate,
  certificateEmailTemplate,
} from "./certificate.template";

/**
 * Full certificate pipeline:
 * 1. Render HTML certificate
 * 2. Convert to PDF via internal Puppeteer pdf-service
 * 3. Send via Resend with PDF attachment
 */
export async function generateAndSendCertificate(data) {
  try {
    const percentage = Math.round((data.score / data.total) * 100);

    const html = certificateTemplate({
      ...data,
      percentage,
      topics: [...new Set(data.topics)],
      date: new Date(data.completedAt).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }),
    });

    const pdfServiceUrl = process.env.PDF_SERVICE_URL;
    if (!pdfServiceUrl) {
      throw new Error("PDF_SERVICE_URL is not configured");
    }

    // Generate PDF via internal Puppeteer pdf-service
    console.log("Generating PDF for", data.name);
    const pdfRes = await fetch(`${pdfServiceUrl}/render-pdf`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-key": process.env.PDF_SERVICE_API_KEY,
      },
      body: JSON.stringify({ html, landscape: true }),
    });

    if (!pdfRes.ok) {
      const errText = await pdfRes.text().catch(() => "");
      throw new Error(
        `PDF service failed (${pdfRes.status}): ${errText}`,
      );
    }

    const pdfBuffer = Buffer.from(await pdfRes.arrayBuffer());
    console.log("PDF generated, size:", pdfBuffer.length, "bytes");

    // Send email with PDF attachment
    const resend = getResend();
    if (!resend) {
      console.warn("Skipping email — Resend not configured");
      return;
    }

    const result = await resend.emails.send({
      from: process.env.EMAIL_FROM || "SkillYards <certificates@skillyards.in>",
      to: [data.email],
      subject: `Your SkillYards Certificate — ${percentage}% Score`,
      html: certificateEmailTemplate({
        name: data.name,
        percentage,
        score: data.score,
        total: data.total,
      }),
      attachments: [
        {
          filename: `SkillYards-Certificate-${data.name.replace(/\s+/g, "-")}.pdf`,
          content: pdfBuffer.toString("base64"),
        },
      ],
    });

    console.log(`Certificate sent to ${data.email} (${percentage}%)`, result);
  } catch (err) {
    console.error("CERTIFICATE FLOW FAILED:", err);
    throw err;
  }
}
