import { GoogleGenAI } from "@google/genai";
import { db } from "@repo/db";
import { leads, students, payments, counsellingSessions } from "@repo/db/schema";
import { count, sql } from "drizzle-orm";
import { createProtectedRoute } from "@/lib/middleware";
import { crmReleaseHold } from "@/modules/crm/crm.permissions";
import { success, error } from "@/utils/response";

const CRM_SYSTEM_INSTRUCTION = `You are "SkillYards CRM Copilot", an expert, friendly, concise AI assistant embedded inside the SkillYards Sales & Admissions CRM.
Respond cleanly in the user's preferred language (English, Hindi, or Hinglish — match whatever style the user writes in).
Keep answers practical, structured with short bullet points, and directly grounded in SkillYards CRM workflows:
- Routes: / (Dashboard), /analytics (Executive MIS & 5-stage Funnel), /leads (Leads Pipeline), /campaigns (Marketing Campaigns), /duplicates (Duplicate Reviews), /queue (Call Queue), /follow-ups (Follow-up Agenda), /inbox (Omnichannel Inbox with Quick Macros), /counselling (1-on-1 Counselling & -15 dials / -5 connects EOD target relief for Completed/Enrolled sessions), /admissions (Student Enrollment, Scholarships EARLY-10 / SKY-MERIT-15 / WOMEN-TECH-20, 18% GST, Full / 2-Part / 0% 10-Month EMI, Fee Receipts), /installments (Aging Overdue/Due Soon/Upcoming, Reminders, Collect, Razorpay UPI QR), /incentives (Sales Incentives), /cohorts (Academic Batches), /cadences (WhatsApp Drip Workflows), /eod (EOD Reports).
Never invent database records or numbers outside the live snapshot provided in context. If asked to draft a WhatsApp/SMS/call script, provide a crisp, ready-to-send EdTech message.`;

async function fetchLiveCrmSnapshot() {
  const snapshot = {
    totalLeads: null,
    totalStudents: null,
    totalSessions: null,
    totalPayments: null,
  };

  try {
    const [leadsRes] = await db.select({ val: count() }).from(leads);
    snapshot.totalLeads = Number(leadsRes?.val || 0);

    const [studentsRes] = await db.select({ val: count() }).from(students);
    snapshot.totalStudents = Number(studentsRes?.val || 0);

    const [sessionsRes] = await db.select({ val: count() }).from(counsellingSessions);
    snapshot.totalSessions = Number(sessionsRes?.val || 0);

    const [paymentsRes] = await db
      .select({ sum: sql`COALESCE(SUM(${payments.amount}), 0)` })
      .from(payments);
    snapshot.totalPayments = Number(paymentsRes?.sum || 0);
  } catch (err) {
    console.warn("Chatbot live DB snapshot skipped:", err.message);
  }

  return snapshot;
}

function inferQuickActions(message = "", reply = "") {
  const combined = `${message} ${reply}`.toLowerCase();
  const actions = [];
  const pushUnique = (label, href) => {
    if (!actions.some((a) => a.href === href) && actions.length < 3) {
      actions.push({ label, href });
    }
  };

  if (/(installment|overdue|emi|razorpay|upi|due)/.test(combined)) {
    pushUnique("Open Installments Desk", "/installments");
  }
  if (/(enroll|admission|receipt|scholarship|gst)/.test(combined)) {
    pushUnique("Open Admissions Desk", "/admissions");
  }
  if (/(counselling|counseling|eod|relief|reschedule)/.test(combined)) {
    pushUnique("Open Counselling", "/counselling");
  }
  if (/(inbox|macro|whatsapp web|reply)/.test(combined)) {
    pushUnique("Open Omnichannel Inbox", "/inbox");
  }
  if (/(cadence|drip|workflow|simulator)/.test(combined)) {
    pushUnique("Open Drip Cadences", "/cadences");
  }
  if (/(analytics|mis|funnel|cac|roas|mom)/.test(combined)) {
    pushUnique("Open Executive MIS", "/analytics");
  }
  if (/(lead|pipeline|follow|queue)/.test(combined)) {
    pushUnique("Open Leads Pipeline", "/leads");
  }

  return actions;
}

function buildFallbackReply(message, pathname, liveStats) {
  const q = message.toLowerCase();
  const statsSummary =
    liveStats.totalLeads !== null
      ? `\n\n**Live Database Snapshot:**\n• Leads: **${liveStats.totalLeads}** | Students: **${liveStats.totalStudents}**\n• Counselling Sessions: **${liveStats.totalSessions}** | Payments Collected: **₹${Number(liveStats.totalPayments || 0).toLocaleString("en-IN")}**`
      : "";

  if (/(stat|summary|overview|kitne|total|report|dashboard)/.test(q)) {
    return `Here is the current **SkillYards CRM** operational snapshot:${statsSummary || "\n• Check Executive Analytics for funnel & revenue metrics."}\n\nClick any quick button below to open that desk directly.`;
  }

  if (/(installment|emi|overdue|razorpay|upi|fee)/.test(q)) {
    return `**Fee Installments & EMI Desk (/installments):**\n• **Aging:** \`< 0 days\` = Overdue, \`0–7 days\` = Due Soon, \`> 7 days\` = Upcoming.\n• **⚡ Razorpay:** Generate UPI QR & payment links with 1-click WhatsApp sharing.\n• **🧾 Collect:** Record full/partial payments and issue printable/WhatsApp receipts.${statsSummary}`;
  }

  if (/(counselling|eod|relief|reschedule)/.test(q)) {
    return `**Counselling & EOD Relief (/counselling):**\n• Marking a session **Completed** or **Enrolled** automatically credits **-15 Dials** and **-5 Connects** to the rep's EOD target.\n• Rescheduling preserves the original audit timeline.${statsSummary}`;
  }

  if (/(enroll|admission|gst|scholarship|receipt)/.test(q)) {
    return `**Admissions & Enrollment (/admissions):**\n• Apply scholarships (\`EARLY-10\`, \`SKY-MERIT-15\`, \`WOMEN-TECH-20\`) + optional 18% GST.\n• Choose 100% Upfront, 2-Part Installment, or 0% 10-Month EMI.\n• Automatically generates Student ID, updates Lead to \`converted\`, and opens the Official Receipt.${statsSummary}`;
  }

  return `Hi! I'm **SkillYards CRM Copilot** (current page: \`${pathname}\`).${statsSummary}\n\nAsk me about **Pending Fees/EMI**, **Admissions & GST**, **Counselling & EOD Dial Relief**, **Drip Cadences**, **Analytics MIS**, or **WhatsApp Sales Scripts**.`;
}

/**
 * POST /api/crm/chatbot
 * Conversational CRM Copilot backed by @google/genai (when GEMINI_API_KEY is configured)
 * and live PostgreSQL CRM metrics with seamless resilient fallback.
 */
async function chatbotHandler(req, { ctx }) {
  try {
    const body = await req.json();
    const {
      message,
      pathname = "/",
      previousInteractionId = null,
    } = body || {};

    if (!message || !String(message).trim()) {
      return Response.json(error("Message is required"), { status: 400 });
    }

    const userText = String(message).trim();
    const liveStats = await fetchLiveCrmSnapshot();
    const apiKey = process.env.GEMINI_API_KEY;

    if (apiKey) {
      try {
        const client = new GoogleGenAI({ apiKey });
        const contextualInput = [
          `User Role: ${ctx.user?.role || "CRM_STAFF"} (${ctx.user?.name || "Counsellor"})`,
          `Current CRM Page: ${pathname}`,
          liveStats.totalLeads !== null
            ? `Live CRM DB Stats -> Total Leads: ${liveStats.totalLeads}, Enrolled Students: ${liveStats.totalStudents}, Counselling Sessions: ${liveStats.totalSessions}, Payments Collected: INR ${liveStats.totalPayments}`
            : "Live DB Stats: unavailable",
          `User Question: ${userText}`,
        ].join("\n");

        const interaction = await client.interactions.create({
          model: "gemini-4-hydrogen",
          system_instruction: CRM_SYSTEM_INSTRUCTION,
          input: contextualInput,
          ...(previousInteractionId ? { previous_interaction_id: previousInteractionId } : {}),
        });

        const replyText =
          interaction?.output_text?.trim() ||
          buildFallbackReply(userText, pathname, liveStats);

        return Response.json(
          success(
            {
              reply: replyText,
              interactionId: interaction?.id || null,
              source: "gemini",
              liveStats,
              actions: inferQuickActions(userText, replyText),
            },
            "Chatbot response generated"
          )
        );
      } catch (aiErr) {
        console.warn("Gemini API fallback triggered:", aiErr.message);
      }
    }

    const fallbackReply = buildFallbackReply(userText, pathname, liveStats);
    return Response.json(
      success(
        {
          reply: fallbackReply,
          interactionId: null,
          source: liveStats.totalLeads !== null ? "crm-live" : "assistant",
          liveStats,
          actions: inferQuickActions(userText, fallbackReply),
        },
        "Chatbot response compiled"
      )
    );
  } catch (err) {
    ctx.error?.("CRM_CHATBOT_FAILED", { error: err.message });
    return Response.json(
      error(err.message || "Failed to process chatbot request"),
      { status: 500 }
    );
  }
}

export const POST = createProtectedRoute(chatbotHandler, { policy: crmReleaseHold });
