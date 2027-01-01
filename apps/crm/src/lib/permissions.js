// Navigation mirrors the scopes enforced by the API. Modules with simulated
// operations stay out of the live workspace until their release checks pass.
export function resolvePersona(user, roles = []) {
  if (!user?.id) return null;
  if (["ADMIN", "MANAGER"].includes(user.role) || roles.some(r => ["crm_admin", "sales_manager"].includes(r))) {
    return { key: "sales_manager", label: "CRM Manager" };
  }
  if (roles.includes("sales_lead")) return { key: "sales_lead", label: "Sales Lead" };
  if (roles.includes("counsellor")) return { key: "counsellor", label: "Counsellor" };
  if (user.role === "SALES" || roles.some(r => ["bda", "telecaller"].includes(r))) {
    return { key: "telecaller", label: "Sales Representative" };
  }
  return null;
}

export function getPermissionsForUser(user, crmRoles = []) {
  const persona = resolvePersona(user, crmRoles);
  const isManager = persona?.key === "sales_manager";
  const allowedRoutes = persona ? ["/", "/leads", "/follow-ups"] : [];
  if (isManager) allowedRoutes.push("/counselling", "/duplicates", "/queue", "/admissions", "/analytics");
  return {
    persona, personaKey: persona?.key, isManager, allowedRoutes,
    canResolveDuplicates: isManager,
    canViewAllTeam: isManager,
    canBulkReassign: isManager,
    canAccessRoute(href) {
      const path = href.split(/[?#]/)[0];
      return allowedRoutes.includes(path) || (!!persona && /^\/leads\/[^/]+$/.test(path));
    },
  };
}
