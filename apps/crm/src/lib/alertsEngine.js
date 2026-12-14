/**
 * Skillyards CRM — Real-Time Notification & SLA Alert Center Engine
 * Aggregates live actionable alerts across Counselling, Follow-ups, Installments/EMI,
 * Hot Leads waiting for 1st call, and Unattended Lead SLA Breaches.
 */

import { calculateLeadPropensityScore } from "@/lib/leadIntelligence";
import {
  loadRoutingConfig,
  evaluateLeadSlaStatuses,
  CUSTOM_LEADS_STORAGE_KEY,
} from "@/lib/leadRoutingEngine";

export const READ_ALERTS_STORAGE_KEY = "skillyards_read_alert_ids";
export const DISMISSED_ALERTS_STORAGE_KEY = "skillyards_dismissed_alert_ids";

const BASE_ACTIVE_LEADS = [
  {
    id: "lead-102",
    fullName: "Ananya Iyer",
    status: "new",
    assignedToUserName: "Vikram Malhotra",
    createdAt: new Date(Date.now() - 28 * 60000).toISOString(),
    enquiryCourse: "Data Science & AI",
  },
  {
    id: "lead-104",
    fullName: "Sneha Mukherjee",
    status: "qualified",
    assignedToUserName: "Amit Kumar",
    createdAt: new Date(Date.now() - 45 * 60000).toISOString(),
    enquiryCourse: "Full Stack Web Development (MERN)",
    hasFirstCall: false,
  },
];

export function loadReadAlertIds() {
  if (typeof window === "undefined") return new Set();
  try {
    const arr = JSON.parse(localStorage.getItem(READ_ALERTS_STORAGE_KEY) || "[]");
    return new Set(Array.isArray(arr) ? arr : []);
  } catch (_) {
    return new Set();
  }
}

export function saveReadAlertIds(idSet) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(READ_ALERTS_STORAGE_KEY, JSON.stringify(Array.from(idSet)));
  } catch (_) {}
}

export function loadDismissedAlertIds() {
  if (typeof window === "undefined") return new Set();
  try {
    const arr = JSON.parse(localStorage.getItem(DISMISSED_ALERTS_STORAGE_KEY) || "[]");
    return new Set(Array.isArray(arr) ? arr : []);
  } catch (_) {
    return new Set();
  }
}

export function saveDismissedAlertIds(idSet) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DISMISSED_ALERTS_STORAGE_KEY, JSON.stringify(Array.from(idSet)));
  } catch (_) {}
}

/**
 * Generates sorted actionable notifications from current CRM client/local state.
 */
export function buildLiveCrmAlerts(nowMs = Date.now()) {
  const readIds = loadReadAlertIds();
  const dismissedIds = loadDismissedAlertIds();
  const routingConfig = loadRoutingConfig();
  const todayStr = new Date(nowMs).toISOString().split("T")[0];

  const alerts = [];

  // 1. Custom + Base Leads -> Unattended SLA Breaches & Hot Leads Waiting 1st Call
  let customLeads = [];
  if (typeof window !== "undefined") {
    try {
      customLeads = JSON.parse(localStorage.getItem(CUSTOM_LEADS_STORAGE_KEY) || "[]");
    } catch (_) {}
  }
  const allLeads = [...(Array.isArray(customLeads) ? customLeads : []), ...BASE_ACTIVE_LEADS];
  const slaResults = evaluateLeadSlaStatuses(allLeads, routingConfig.slaMinutes, nowMs);

  const breached = slaResults.filter((l) => l.isBreached);
  if (breached.length > 0) {
    const top = breached[0];
    alerts.push({
      id: `sla-breach-${breached.length}-${top.id}`,
      category: "sla",
      badge: "SLA BREACH",
      severity: "critical",
      title: `${breached.length} Lead${breached.length > 1 ? "s" : ""} Missed ${routingConfig.slaMinutes}m SLA`,
      description: `${top.fullName} (${top.enquiryCourse || "Enquiry"}) unattended for ${top.elapsedMinutes}m • Owner: ${top.assignedToUserName || "Unassigned"}.`,
      timeLabel: `${top.elapsedMinutes}m overdue`,
      href: "/routing",
      actionLabel: "Auto-Reassign",
      priority: 1,
    });
  }

  // Hot Intent Leads (Score >= 75) waiting for 1st call / action
  for (const lead of allLeads.slice(0, 12)) {
    if (lead.status === "converted" || lead.status === "lost") continue;
    const intel = calculateLeadPropensityScore(lead);
    if (intel.score >= 75 && (lead.status === "new" || lead.hasFirstCall === false)) {
      alerts.push({
        id: `hot-lead-${lead.id}`,
        category: "hot_lead",
        badge: `HOT ${intel.score}%`,
        severity: "high",
        title: `Hot Lead Waiting 1st Call: ${lead.fullName}`,
        description: `${lead.enquiryCourse || "Tech Cohort"} • Propensity ${intel.score}/100. ${intel.recommendedAction}.`,
        timeLabel: "High Intent",
        href: `/leads?search=${encodeURIComponent(lead.fullName)}`,
        actionLabel: "Call Now",
        priority: 2,
      });
      break; // Keep top hot alert concise
    }
  }

  // 2. Counselling Sessions starting soon / scheduled today
  let customSessions = [];
  if (typeof window !== "undefined") {
    try {
      customSessions = JSON.parse(localStorage.getItem("skillyards_custom_counselling_sessions") || "[]");
    } catch (_) {}
  }
  const bookedToday = (Array.isArray(customSessions) ? customSessions : []).filter(
    (s) => s.outcome === "session_booked" && (!s.sessionDate || s.sessionDate === todayStr)
  );
  if (bookedToday.length > 0) {
    const firstSess = bookedToday[0];
    alerts.push({
      id: `counselling-live-${bookedToday.length}-${firstSess.id}`,
      category: "counselling",
      badge: "IN 15 MIN",
      severity: "high",
      title: `Counselling Session Starting Soon`,
      description: `${firstSess.studentName} (${firstSess.courseInterest || "MERN Stack"}) with ${firstSess.counselorName || "Mentor"} — ${bookedToday.length} booked today.`,
      timeLabel: "15m left",
      href: "/counselling",
      actionLabel: "Open Desk",
      priority: 2,
    });
  } else {
    alerts.push({
      id: `counselling-default-${todayStr}`,
      category: "counselling",
      badge: "STARTING IN 15M",
      severity: "high",
      title: "Counselling Session Starting in 15 mins",
      description: "Ananya Verma (Data Science & AI) scheduled with Vikram Malhotra — room ready.",
      timeLabel: "In 15m",
      href: "/counselling",
      actionLabel: "Join Desk",
      priority: 2,
    });
  }

  // 3. Overdue Follow-ups (including Workflow Simulator callbacks)
  let customFollowUps = [];
  if (typeof window !== "undefined") {
    try {
      customFollowUps = JSON.parse(localStorage.getItem("skillyards_custom_followups") || "[]");
    } catch (_) {}
  }
  const pendingFollowUps = (Array.isArray(customFollowUps) ? customFollowUps : []).filter(
    (f) => f.status !== "completed"
  );
  alerts.push({
    id: `followup-overdue-${pendingFollowUps.length || "base"}-${todayStr}`,
    category: "followup",
    badge: "OVERDUE",
    severity: "critical",
    title: pendingFollowUps.length > 0
      ? `${pendingFollowUps.length} Urgent Follow-up Callback${pendingFollowUps.length > 1 ? "s" : ""} Due`
      : "Overdue Callback Required",
    description: pendingFollowUps.length > 0
      ? `${pendingFollowUps[0].leadName || "Candidate"} queued for urgent callback (${pendingFollowUps[0].course || "Admission Follow-up"}).`
      : "Divya Nair & 2 callbacks pending past scheduled reminder time.",
    timeLabel: "Action Due",
    href: "/follow-ups",
    actionLabel: "Open Agenda",
    priority: 1,
  });

  return alerts
    .filter((a) => !dismissedIds.has(a.id))
    .map((a) => ({
      ...a,
      unread: !readIds.has(a.id),
    }))
    .sort((a, b) => a.priority - b.priority);
}
