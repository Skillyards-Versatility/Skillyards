/**
 * Skillyards Sales CRM — Chatbot Knowledge Base & Resilient Fallback Engine
 * Powers instant CRM guidance, route navigation, sales scripts, and offline assistance.
 */

export const PAGE_CONTEXT_MAP = {
  "/": {
    label: "Command Center",
    prompts: [
      "Summarize CRM modules",
      "How to add a new lead?",
      "Explain EOD dial relief rule",
    ],
  },
  "/leads": {
    label: "Leads Pipeline",
    prompts: [
      "How does Lead Propensity Score work?",
      "How to enroll a lead as student?",
      "Show WhatsApp pitch for brochure",
    ],
  },
  "/analytics": {
    label: "Executive MIS & Analytics",
    prompts: [
      "What is Blended CAC & MoM growth?",
      "Explain 5-stage admissions funnel",
      "How to export MIS report?",
    ],
  },
  "/counselling": {
    label: "Counselling Sessions",
    prompts: [
      "Explain EOD dial target relief",
      "How does reschedule history work?",
      "What happens when outcome is Enrolled?",
    ],
  },
  "/admissions": {
    label: "Admissions & Fee Desk",
    prompts: [
      "How to apply scholarship & 18% GST?",
      "Explain 0% EMI vs 2-Part Installment",
      "How to print official fee receipt?",
    ],
  },
  "/installments": {
    label: "Fee Installments & EMI",
    prompts: [
      "How does overdue aging work?",
      "Give WhatsApp overdue fee reminder",
      "How to generate Razorpay UPI link?",
    ],
  },
  "/inbox": {
    label: "Omnichannel Inbox",
    prompts: [
      "How do Quick Macros work?",
      "Does WhatsApp Web open automatically?",
      "Explain Candidate Intelligence sidebar",
    ],
  },
  "/cadences": {
    label: "WhatsApp Drip Cadences",
    prompts: [
      "How does Visual Workflow Builder work?",
      "Explain 1-Click EdTech Recipes",
      "How to test in Workflow Simulator?",
    ],
  },
  "/eod": {
    label: "EOD Telecalling Reports",
    prompts: [
      "How is counselling relief calculated?",
      "How does supervisor locking work?",
    ],
  },
};

export function getPageContext(pathname = "/") {
  if (PAGE_CONTEXT_MAP[pathname]) {
    return PAGE_CONTEXT_MAP[pathname];
  }
  const matchedKey = Object.keys(PAGE_CONTEXT_MAP).find(
    (key) => key !== "/" && pathname.startsWith(key)
  );
  return (
    PAGE_CONTEXT_MAP[matchedKey] || {
      label: "SkillYards CRM",
      prompts: [
        "Open Fee Installments & EMI",
        "How to enroll a new student?",
        "Give 0% EMI WhatsApp pitch",
        "Explain EOD counselling relief",
      ],
    }
  );
}

/**
 * Rule-based CRM Copilot responder (works 100% offline or when Gemini key is absent)
 */
export function buildCrmChatbotReply(message = "", { pathname = "/", liveStats = null } = {}) {
  const q = String(message || "").toLowerCase().trim();

  const statsLine = liveStats
    ? `\n\n**Live CRM Snapshot:**\n• Total Leads: **${liveStats.totalLeads ?? 0}**\n• Enrolled Students: **${liveStats.totalStudents ?? 0}**\n• Counselling Sessions: **${liveStats.totalSessions ?? 0}**\n• Revenue Recorded: **₹${Number(liveStats.totalPayments || 0).toLocaleString("en-IN")}**`
    : "";

  // 1. Live stats / overview / summary
  if (/(stat|summary|overview|kitne|total|report|dashboard|aaj|status|kya chal)/.test(q) && !/(emi|fee|installment|cac|mom|eod)/.test(q)) {
    return {
      reply:
        `Here is your **SkillYards CRM Operations Summary**:${statsLine || "\n• Open **Executive Analytics** for funnel drop-offs, CAC, ROAS, and cohort fill rates.\n• Open **Leads Pipeline** for new inquiries and AI propensity scores.\n• Open **Fee Installments** to check overdue dues."}\n\nWhich desk would you like to jump into?`,
      actions: [
        { label: "Executive MIS", href: "/analytics" },
        { label: "Leads Pipeline", href: "/leads" },
        { label: "Installments Desk", href: "/installments" },
      ],
      suggestions: ["Check overdue fees", "Explain admissions funnel", "Give WhatsApp follow-up script"],
    };
  }

  // 2. Admissions & Student Enrollment
  if (/(enroll|admission|gst|scholarship|receipt|student id|convert)/.test(q)) {
    return {
      reply:
        `**Admissions & Enrollment Workflow:**\n• Click **+ Enroll Student** on \`/admissions\` (or directly from a Lead profile).\n• Select **Course** (e.g., MERN ₹45,000, Data Science ₹55,000), **Cohort Batch**, and **Scholarship** (\`EARLY-10\`, \`SKY-MERIT-15\`, \`WOMEN-TECH-20\`).\n• Toggle **18% GST** and pick a plan: **100% Full**, **2-Part Installment (50%)**, or **0% 10-Month EMI (10% advance)**.\n• Submitting generates a **Student ID (\`SKY-2026-XXXX\`)**, marks the lead **Converted**, and opens the printable **Official Fee Receipt**.`,
      actions: [
        { label: "Open Admissions Desk", href: "/admissions" },
        { label: "Open Academic Batches", href: "/cohorts" },
      ],
      suggestions: ["How does 0% EMI work?", "How to collect pending balance?", "Open Installments Desk"],
    };
  }

  // 3. Fee Installments, Overdue Aging & Razorpay
  if (/(installment|emi|overdue|due|razorpay|upi|qr|collect|receivable|balance|fee|fees)/.test(q)) {
    return {
      reply:
        `**Fee Installments, Aging & Razorpay Recovery:**\n• **Dynamic Aging:** Due date \`< today\` = **Overdue** (red), within \`7 days\` = **Due Soon**, \`> 7 days\` = **Upcoming**.\n• **⚡ Razorpay:** Generates a \`rzp.io\` link + scannable UPI QR code with 1-click WhatsApp/SMS share and webhook test mode.\n• **💬 Remind:** Sends pre-filled WhatsApp/SMS/Email alerts with UPI deep link (\`upcoming_3days\`, \`due_today\`, \`overdue_notice\`, \`emi_monthly\`).\n• **🧾 Collect:** Records full or partial payment (\`UPI\`, \`NEFT\`, \`Card\`, \`Cash\`, \`NBFC\`) and generates an instant PDF/WhatsApp receipt.`,
      actions: [
        { label: "Open Installments Desk", href: "/installments" },
        { label: "Open Admissions Ledger", href: "/admissions" },
      ],
      suggestions: ["Give overdue fee WhatsApp message", "Give 0% EMI pitch script", "Explain Blended CAC"],
    };
  }

  // 4. Counselling & EOD Dial Relief
  if (/(counselling|counseling|demo|eod|relief|reschedule|outcome|dial)/.test(q)) {
    return {
      reply:
        `**Counselling & EOD Target Relief (SPEC-6 Policy):**\n• Sessions marked **Completed** or **Enrolled** automatically credit **-15 Dials** and **-5 Connects** toward the counsellor's daily EOD target.\n• Booking with a candidate's phone auto-links to their Lead record and moves status to \`counselling_scheduled\`.\n• **Reschedule** keeps the same session ID and logs \`old date → new date\` in an immutable audit drawer.`,
      actions: [
        { label: "Open Counselling Desk", href: "/counselling" },
        { label: "Open EOD Reports", href: "/eod" },
      ],
      suggestions: ["How to reduce demo no-shows?", "Open Drip Cadences", "How to enroll student?"],
    };
  }

  // 5. WhatsApp Pitch / Sales Scripts / Templates / Macros
  if (/(pitch|script|template|macro|message|whatsapp|brochure|copy|draft|reply)/.test(q)) {
    const sampleScript =
      "Hi [Student Name]! 🚀 Welcome to Skillyards. With our 80:20 practical program, you build 15+ live projects and get 100% placement assistance. Flexible 0% EMI starts at ~₹4,500/mo with up to 15% Merit Scholarship (Code: SKY-MERIT-15). Would you like to book your free 1-on-1 demo class today?";
    return {
      reply:
        `**Ready-to-Use Counsellor WhatsApp Pitch:**\n"${sampleScript}"\n\n💡 You can also use **1-Click Quick Macros** (\`Brochure\`, \`1-on-1 Counselling\`, \`30% Merit Scholarship\`, \`0% EMI Schedule\`, \`Class Timings\`) inside **Omnichannel Inbox**.`,
      copyText: sampleScript,
      actions: [
        { label: "Open Omnichannel Inbox", href: "/inbox" },
        { label: "Open Drip Cadences", href: "/cadences" },
      ],
      suggestions: ["Give overdue fee WhatsApp message", "How do Drip Cadences work?"],
    };
  }

  // 6. Drip Cadences & Automation
  if (/(cadence|drip|workflow|automation|no-show|simulator|recipe)/.test(q)) {
    return {
      reply:
        `**WhatsApp Drip Cadences & Workflow Builder (\`/cadences\`):**\n• **Visual Flowchart:** Connects *Website Lead Trigger ➔ Instant WhatsApp Brochure ➔ 24h Delay ➔ Click Branch (VIP Demo vs Counsellor Callback) ➔ SMS Meet Pass*.\n• **1-Click EdTech Recipes:** Instant Lead Intake, Demo Confirmation (\`24h + 1h\` reminders), and Overdue Fee Recovery (\`3-day prior\`, \`due date\`, \`overdue\`).\n• **Workflow Simulator:** Test triggers safely without spending live WhatsApp/SMS credits.`,
      actions: [{ label: "Open Drip Cadences", href: "/cadences" }],
      suggestions: ["Open Omnichannel Inbox", "Explain EOD relief rule"],
    };
  }

  // 7. Omnichannel Inbox
  if (/(inbox|chat|conversation|thread|dossier)/.test(q)) {
    return {
      reply:
        `**Omnichannel Inbox (\`/inbox\`):**\n• **3-Column Split:** Left = Thread Cards (\`All\`, \`WhatsApp\`, \`Unread\`, \`In Cadence\`), Center = Chat Stream + Quick Macros + Composer, Right = Candidate Intelligence Dossier.\n• Check **Launch WhatsApp Web on Send** to open \`wa.me\` directly on send while logging \`OUTREACH_SENT\` audit events.\n• Update lead status (\`Qualified\`, \`Converted\`, etc.) and view Tuition Dues right from the right dossier.`,
      actions: [{ label: "Open Omnichannel Inbox", href: "/inbox" }],
      suggestions: ["Give WhatsApp follow-up script", "Open Leads Pipeline"],
    };
  }

  // 8. Executive MIS Analytics, CAC, MoM, Funnel
  if (/(analytics|mis|funnel|cac|mom|roas|benchmark|leaderboard|cohort)/.test(q)) {
    return {
      reply:
        `**Executive MIS Analytics (\`/analytics\`):**\n• **Funnel Chart (3 Modes):** Switch between **Waterfall Flow**, **3D Funnel**, and **Velocity Matrix** across 5 stages (Inquiries ➔ Tele-Contacted ➔ Qualified ➔ Counselling ➔ Enrolled).\n• **MoM Growth:** Month-over-Month % revenue growth.\n• **Blended CAC:** Total marketing spend ÷ Total admissions (Paid + Organic).\n• **Industry Benchmark (11.5%):** EdTech average inquiry-to-admission yield.`,
      actions: [
        { label: "Open Executive Analytics", href: "/analytics" },
        { label: "Open Academic Batches", href: "/cohorts" },
      ],
      suggestions: ["How to export MIS CSV?", "Check Fee Installments"],
    };
  }

  // 9. Leads, Duplicates, Call Queue, Follow-ups, Incentives
  if (/(lead|duplicate|queue|follow|incentive|commission|campaign)/.test(q)) {
    return {
      reply:
        `**Lead & Sales Operations Shortcuts:**\n• **Leads (\`/leads\`):** Track New, Contacted, Qualified, Converted leads + AI Propensity Score (\`Hot 80+\`, \`Warm 50-80\`, \`Cold <50\`).\n• **Call Queue (\`/queue\`) & Follow-ups (\`/follow-ups\`):** Prioritized daily dialer agenda.\n• **Duplicates (\`/duplicates\`):** Merge conflicting phone/email leads cleanly.\n• **Sales Incentives (\`/incentives\`):** Track slab commissions and payouts.`,
      actions: [
        { label: "Leads Pipeline", href: "/leads" },
        { label: "Follow-ups", href: "/follow-ups" },
        { label: "Call Queue", href: "/queue" },
      ],
      suggestions: ["How to enroll a lead?", "Check Counselling Sessions"],
    };
  }

  // 10. Help / Greeting / General fallback
  const pageCtx = getPageContext(pathname);
  return {
    reply:
      `Namaste! Main **SkillYards CRM Copilot** hoon (currently viewing **${pageCtx.label}**).${statsLine}\n\nAap mujhse pooch sakte hain:\n• **Admissions & Fees:** Student enroll, GST/Scholarship, 0% EMI, Razorpay links\n• **Installments & Recovery:** Overdue aging, WhatsApp reminders, receipts\n• **Counselling & EOD:** Session booking, reschedule, -15 dial target relief\n• **Scripts & Navigation:** Ready-to-copy WhatsApp pitches ya kisi bhi page par quick jump`,
    actions: [
      { label: "Leads", href: "/leads" },
      { label: "Counselling", href: "/counselling" },
      { label: "Installments", href: "/installments" },
      { label: "Analytics MIS", href: "/analytics" },
    ],
    suggestions: pageCtx.prompts,
  };
}
