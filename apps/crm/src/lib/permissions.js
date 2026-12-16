/**
 * Skillyards Sales CRM — Role & Persona Permissions Matrix
 * Single source of truth for instant RBAC persona previewing across navbar, sidebar, and pages.
 */

export const CRM_PERSONAS = [
  {
    key: "sales_manager",
    role: "ADMIN",
    label: "Sales Manager / Admin",
    shortLabel: "Manager / Admin",
    crmRoles: ["crm_admin", "sales_manager"],
    sampleName: "Priya Sharma",
    description: "Full team access, MIS analytics, payouts & EOD amendments",
    allowedRoutes: [
      "/",
      "/analytics",
      "/leads",
      "/campaigns",
      "/duplicates",
      "/queue",
      "/follow-ups",
      "/inbox",
      "/counselling",
      "/admissions",
      "/installments",
      "/incentives",
      "/cohorts",
      "/cadences",
      "/eod",
    ],
  },
  {
    key: "counsellor",
    role: "STAFF",
    label: "Senior Counsellor",
    shortLabel: "Counsellor",
    crmRoles: ["counsellor"],
    sampleName: "Amit Kumar",
    description: "Counselling bookings, admissions, installments & target relief",
    allowedRoutes: [
      "/",
      "/leads",
      "/queue",
      "/follow-ups",
      "/inbox",
      "/counselling",
      "/admissions",
      "/installments",
      "/cohorts",
      "/eod",
    ],
  },
  {
    key: "telecaller",
    role: "STAFF",
    label: "Telecaller Rep",
    shortLabel: "Telecaller",
    crmRoles: ["telecaller"],
    sampleName: "Vikram Malhotra",
    description: "Lead intake, call dials, follow-up queue & own EOD",
    allowedRoutes: [
      "/",
      "/leads",
      "/queue",
      "/follow-ups",
      "/inbox",
      "/counselling",
      "/eod",
    ],
  },
];

export const PERSONA_BY_KEY = Object.fromEntries(
  CRM_PERSONAS.map((p) => [p.key, p])
);

export function resolvePersona(user, crmRoles = []) {
  const roles = Array.isArray(crmRoles) ? crmRoles : [];

  if (
    roles.includes("crm_admin") ||
    roles.includes("sales_manager") ||
    user?.role === "ADMIN" ||
    user?.role === "MANAGER"
  ) {
    return PERSONA_BY_KEY.sales_manager;
  }

  if (roles.includes("telecaller") || roles.includes("bda")) {
    return PERSONA_BY_KEY.telecaller;
  }

  if (roles.includes("counsellor")) {
    return PERSONA_BY_KEY.counsellor;
  }

  return PERSONA_BY_KEY.sales_manager;
}

export function getPermissionsForUser(user, crmRoles = []) {
  const persona = resolvePersona(user, crmRoles);
  const allowedSet = new Set(persona.allowedRoutes);
  const isManager = persona.key === "sales_manager";
  const isCounsellor = persona.key === "counsellor";
  const isTelecaller = persona.key === "telecaller";

  const canAccessRoute = (href = "/") => {
    const cleanPath = String(href).split("?")[0].split("#")[0] || "/";
    if (allowedSet.has(cleanPath)) return true;
    // Allow dynamic detail sub-routes like /leads/[id] if /leads is allowed
    const baseSegment = "/" + cleanPath.split("/").filter(Boolean)[0];
    return allowedSet.has(baseSegment);
  };

  return {
    persona,
    personaKey: persona.key,
    allowedRoutes: persona.allowedRoutes,
    canAccessRoute,
    isManager,
    isCounsellor,
    isTelecaller,
    canViewAnalytics: isManager,
    canManageCampaigns: isManager,
    canResolveDuplicates: isManager,
    canApprovePayouts: isManager,
    canAmendEod: isManager,
    canViewAllTeam: isManager,
    canBulkReassign: isManager,
    canManageCadences: isManager,
    canManageAdmissions: isManager || isCounsellor,
    canManageInstallments: isManager || isCounsellor,
    canManageCohorts: isManager || isCounsellor,
  };
}
