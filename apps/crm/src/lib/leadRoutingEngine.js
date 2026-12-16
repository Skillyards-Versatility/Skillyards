/**
 * Skillyards CRM — Auto Lead Routing, Round-Robin, Capacity Cap & Unattended SLA Engine
 */

export const ROUTING_STORAGE_KEY = "skillyards_routing_config";
export const ROUTING_LOGS_STORAGE_KEY = "skillyards_routing_logs";
export const CUSTOM_LEADS_STORAGE_KEY = "skillyards_custom_leads";

export const DEFAULT_ROUTING_CONFIG = {
  enabled: true,
  mode: "hybrid", // "hybrid" (Course Rules -> Round-Robin) | "round_robin" | "course_only"
  slaMinutes: 10,
  escalateTarget: "round_robin_next", // "round_robin_next" | "manager_queue"
  roundRobinCursor: 0,
  reps: [
    {
      id: "user-1",
      name: "Priya Patel",
      role: "Senior Counsellor",
      team: "Tech & MERN Desk",
      isActive: true,
      capacityCap: 25,
      currentLoad: 11,
      specialties: ["Full Stack", "MERN", "Web Development"],
    },
    {
      id: "user-2",
      name: "Vikram Malhotra",
      role: "Telecaller / BDA",
      team: "Inside Sales Pod A",
      isActive: true,
      capacityCap: 30,
      currentLoad: 14,
      specialties: ["UI/UX", "Cloud", "DevOps", "Product Design"],
    },
    {
      id: "user-3",
      name: "Amit Kumar",
      role: "Admissions Lead",
      team: "AI & Data Desk",
      isActive: true,
      capacityCap: 20,
      currentLoad: 16,
      specialties: ["Data Science", "AI", "Python", "Cybersecurity"],
    },
    {
      id: "user-4",
      name: "Neha Kapoor",
      role: "Telecaller Rep",
      team: "Inside Sales Pod B",
      isActive: true,
      capacityCap: 25,
      currentLoad: 25, // Intentionally at capacity cap to demonstrate cap skipping
      specialties: ["General Counselling"],
    },
  ],
  courseRules: [
    {
      id: "rule-mern",
      label: "MERN & Full Stack -> Tech Desk",
      keywords: ["mern", "full stack", "web development", "javascript", "react"],
      targetRepId: "user-1",
      teamName: "Tech & MERN Desk",
      priority: 1,
      enabled: true,
    },
    {
      id: "rule-ai",
      label: "Data Science & AI -> Senior Counsellor",
      keywords: ["data science", "ai", "machine learning", "python", "cybersecurity"],
      targetRepId: "user-3",
      teamName: "AI & Data Desk",
      priority: 2,
      enabled: true,
    },
    {
      id: "rule-design",
      label: "Cloud, DevOps & UI/UX -> Inside Sales Pod A",
      keywords: ["ui/ux", "design", "cloud", "devops", "kubernetes"],
      targetRepId: "user-2",
      teamName: "Inside Sales Pod A",
      priority: 3,
      enabled: true,
    },
  ],
};

export function cloneDefaultRoutingConfig() {
  return JSON.parse(JSON.stringify(DEFAULT_ROUTING_CONFIG));
}

export function loadRoutingConfig() {
  if (typeof window === "undefined") {
    return cloneDefaultRoutingConfig();
  }
  try {
    const raw = localStorage.getItem(ROUTING_STORAGE_KEY);
    if (!raw) return cloneDefaultRoutingConfig();
    const parsed = JSON.parse(raw);
    return {
      ...cloneDefaultRoutingConfig(),
      ...parsed,
      reps: Array.isArray(parsed.reps) && parsed.reps.length > 0
        ? parsed.reps
        : cloneDefaultRoutingConfig().reps,
      courseRules: Array.isArray(parsed.courseRules)
        ? parsed.courseRules
        : cloneDefaultRoutingConfig().courseRules,
    };
  } catch (_) {
    return cloneDefaultRoutingConfig();
  }
}

export function saveRoutingConfig(config) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ROUTING_STORAGE_KEY, JSON.stringify(config));
    window.dispatchEvent(new Event("skillyards-crm-alerts-updated"));
  } catch (_) {}
}

export function loadRoutingLogs() {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(ROUTING_LOGS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

export function appendRoutingLogs(entries = []) {
  if (typeof window === "undefined" || !entries.length) return;
  try {
    const existing = loadRoutingLogs();
    const merged = [...entries, ...existing].slice(0, 100);
    localStorage.setItem(ROUTING_LOGS_STORAGE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new Event("skillyards-crm-alerts-updated"));
  } catch (_) {}
}

/**
 * Matches a lead's course string against enabled course rules sorted by priority.
 */
export function matchCourseRule(courseText = "", courseRules = []) {
  const haystack = String(courseText || "").toLowerCase().trim();
  if (!haystack) return null;

  const sorted = [...courseRules]
    .filter((r) => r.enabled)
    .sort((a, b) => (a.priority || 99) - (b.priority || 99));

  for (const rule of sorted) {
    const keywords = Array.isArray(rule.keywords)
      ? rule.keywords
      : String(rule.keywords || "")
          .split(",")
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean);

    if (keywords.some((kw) => kw && haystack.includes(kw.toLowerCase()))) {
      return rule;
    }
  }
  return null;
}

/**
 * Picks the next eligible active rep using round-robin cursor while honoring capacity caps.
 */
export function pickRoundRobinRep(reps = [], cursor = 0, excludeRepId = null) {
  if (!reps.length) {
    return { rep: null, nextCursor: 0, capOverflow: false };
  }

  const total = reps.length;
  const start = ((cursor % total) + total) % total;

  // Pass 1: Active rep under capacity cap (excluding optional excludeRepId)
  for (let offset = 0; offset < total; offset++) {
    const idx = (start + offset) % total;
    const candidate = reps[idx];
    if (
      candidate.isActive &&
      candidate.id !== excludeRepId &&
      (candidate.currentLoad || 0) < (candidate.capacityCap || 999)
    ) {
      return {
        rep: candidate,
        nextCursor: (idx + 1) % total,
        capOverflow: false,
      };
    }
  }

  // Pass 2: Any active rep under cap (even if excludeRepId was the only one available)
  if (excludeRepId) {
    for (let offset = 0; offset < total; offset++) {
      const idx = (start + offset) % total;
      const candidate = reps[idx];
      if (
        candidate.isActive &&
        (candidate.currentLoad || 0) < (candidate.capacityCap || 999)
      ) {
        return {
          rep: candidate,
          nextCursor: (idx + 1) % total,
          capOverflow: false,
        };
      }
    }
  }

  // Pass 3: All active reps at capacity cap -> fallback to lowest-load active rep
  const activeReps = reps.filter((r) => r.isActive);
  if (activeReps.length > 0) {
    const lowest = [...activeReps].sort(
      (a, b) => (a.currentLoad || 0) - (b.currentLoad || 0)
    )[0];
    const lowestIdx = reps.findIndex((r) => r.id === lowest.id);
    return {
      rep: lowest,
      nextCursor: (lowestIdx + 1) % total,
      capOverflow: true,
    };
  }

  return { rep: reps[0], nextCursor: 0, capOverflow: true };
}

/**
 * Assigns an incoming lead using configured Course Rules, Capacity Caps, and Round-Robin pointer.
 * Returns { assignment, updatedConfig }.
 */
export function assignLeadWithConfig(lead = {}, config = DEFAULT_ROUTING_CONFIG, options = {}) {
  const workingConfig = {
    ...config,
    reps: (config.reps || []).map((r) => ({ ...r })),
  };
  const courseText = lead.enquiryCourse || lead.courseInterest || lead.course || "";
  const excludeRepId = options.excludeRepId || null;

  if (!workingConfig.enabled) {
    const fallbackRep = workingConfig.reps.find((r) => r.isActive) || workingConfig.reps[0];
    return {
      assignment: {
        assignedToUserId: fallbackRep?.id || "user-1",
        assignedToUserName: fallbackRep?.name || "Priya Patel",
        strategy: "manual_fallback",
        ruleLabel: "Routing Engine Paused",
        capSkippedRep: null,
        capOverflow: false,
      },
      updatedConfig: workingConfig,
    };
  }

  let selectedRep = null;
  let strategy = "round_robin";
  let ruleLabel = "Round-Robin Pool Rotation";
  let capSkippedRep = null;
  let capOverflow = false;
  let nextCursor = workingConfig.roundRobinCursor || 0;

  // 1. Course-based rule check for hybrid / course_only
  if (workingConfig.mode !== "round_robin") {
    const matchedRule = matchCourseRule(courseText, workingConfig.courseRules);
    if (matchedRule) {
      const target = workingConfig.reps.find((r) => r.id === matchedRule.targetRepId);
      if (target && target.id !== excludeRepId) {
        if (target.isActive && (target.currentLoad || 0) < (target.capacityCap || 999)) {
          selectedRep = target;
          strategy = "course_rule";
          ruleLabel = matchedRule.label;
        } else {
          capSkippedRep = target.name;
        }
      }
    }
  }

  // 2. Round-Robin fallback (respecting active status + capacity cap)
  if (!selectedRep) {
    const rr = pickRoundRobinRep(workingConfig.reps, nextCursor, excludeRepId);
    selectedRep = rr.rep;
    nextCursor = rr.nextCursor;
    capOverflow = rr.capOverflow;
    strategy = capSkippedRep ? "cap_overflow_round_robin" : "round_robin";
    if (capSkippedRep) {
      ruleLabel = `Course Rep (${capSkippedRep}) at Cap -> Round-Robin`;
    }
  }

  if (selectedRep) {
    const idx = workingConfig.reps.findIndex((r) => r.id === selectedRep.id);
    if (idx >= 0) {
      workingConfig.reps[idx].currentLoad = (workingConfig.reps[idx].currentLoad || 0) + 1;
    }
  }
  workingConfig.roundRobinCursor = nextCursor;

  return {
    assignment: {
      assignedToUserId: selectedRep?.id || "user-1",
      assignedToUserName: selectedRep?.name || "Priya Patel",
      assignedTeamName: selectedRep?.team || "Sales Team",
      strategy,
      ruleLabel,
      capSkippedRep,
      capOverflow,
    },
    updatedConfig: workingConfig,
  };
}

/**
 * Evaluates unattended leads ("new" status) against the configured SLA timer (in minutes).
 */
export function evaluateLeadSlaStatuses(leadsList = [], slaMinutes = 10, nowMs = Date.now()) {
  const thresholdMs = Math.max(1, Number(slaMinutes) || 10) * 60 * 1000;

  return leadsList
    .filter((l) => (l.status || "new") === "new")
    .map((lead) => {
      const createdMs = new Date(lead.createdAt || nowMs).getTime();
      const elapsedMs = Math.max(0, nowMs - (Number.isFinite(createdMs) ? createdMs : nowMs));
      const remainingMs = thresholdMs - elapsedMs;
      const isBreached = remainingMs <= 0;

      return {
        ...lead,
        elapsedMinutes: Math.floor(elapsedMs / 60000),
        breachMinutes: isBreached ? Math.max(1, Math.floor(Math.abs(remainingMs) / 60000)) : 0,
        remainingMinutes: isBreached ? 0 : Math.ceil(remainingMs / 60000),
        isBreached,
      };
    })
    .sort((a, b) => b.elapsedMinutes - a.elapsedMinutes);
}

/**
 * Auto-escalates / reassigns breached unattended leads via Round-Robin to a fresh rep.
 */
export function escalateBreachedLeads(leadsList = [], config = DEFAULT_ROUTING_CONFIG, nowMs = Date.now()) {
  const evaluated = evaluateLeadSlaStatuses(leadsList, config.slaMinutes, nowMs);
  const breachedIds = new Set(evaluated.filter((e) => e.isBreached).map((e) => e.id));

  if (breachedIds.size === 0) {
    return { escalatedCount: 0, updatedLeads: leadsList, updatedConfig: config, logs: [] };
  }

  let currentConfig = { ...config, reps: config.reps.map((r) => ({ ...r })) };
  const logs = [];

  const updatedLeads = leadsList.map((lead) => {
    if (!breachedIds.has(lead.id)) return lead;

    const prevOwner = lead.assignedToUserName || "Unassigned";
    const prevOwnerId = lead.assignedToUserId || null;

    // Decrement old owner load slightly if tracked
    if (prevOwnerId) {
      const oldIdx = currentConfig.reps.findIndex((r) => r.id === prevOwnerId);
      if (oldIdx >= 0 && currentConfig.reps[oldIdx].currentLoad > 0) {
        currentConfig.reps[oldIdx].currentLoad -= 1;
      }
    }

    const { assignment, updatedConfig } = assignLeadWithConfig(lead, currentConfig, {
      excludeRepId: prevOwnerId,
    });
    currentConfig = updatedConfig;

    const slaMeta = evaluated.find((e) => e.id === lead.id);
    const escalatedAt = new Date(nowMs).toISOString();

    logs.push({
      id: `log-sla-${nowMs}-${lead.id}`,
      type: "SLA_ESCALATED",
      leadId: lead.id,
      leadName: lead.fullName,
      course: lead.enquiryCourse || "General",
      fromRep: prevOwner,
      toRep: assignment.assignedToUserName,
      reason: `Unattended for ${slaMeta?.elapsedMinutes || config.slaMinutes}m (SLA: ${config.slaMinutes}m)`,
      timestamp: escalatedAt,
    });

    return {
      ...lead,
      assignedToUserId: assignment.assignedToUserId,
      assignedToUserName: assignment.assignedToUserName,
      slaEscalatedAt: escalatedAt,
      slaEscalatedFrom: prevOwner,
      slaReassignCount: (lead.slaReassignCount || 0) + 1,
      createdAt: escalatedAt, // Reset SLA clock after reassignment to new rep
    };
  });

  return {
    escalatedCount: logs.length,
    updatedLeads,
    updatedConfig: currentConfig,
    logs,
  };
}
