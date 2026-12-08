"use client";

import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { crmApi } from "@/lib/api";
import {
  PERSONA_BY_KEY,
  getPermissionsForUser,
} from "@/lib/permissions";

const AuthContext = createContext(null);
const PERSONA_STORAGE_KEY = "skillyards_crm_persona_preview";

const DEFAULT_DEMO_USER = {
  id: "u-101",
  name: "Priya Sharma",
  email: "priya.sharma@skillyards.com",
  role: "ADMIN",
  roleTitle: "Sales Manager / Admin",
};

export function AuthProvider({ children }) {
  const [realSession, setRealSession] = useState(null);
  const [user, setUser] = useState(null);
  const [crmRoles, setCrmRoles] = useState([]);
  const [activePersonaKey, setActivePersonaKey] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const applyPersonaOverride = (personaKey, baseUser) => {
    const persona = PERSONA_BY_KEY[personaKey];
    if (!persona) return false;

    setActivePersonaKey(persona.key);
    setUser({
      ...(baseUser || DEFAULT_DEMO_USER),
      name: persona.sampleName || baseUser?.name || DEFAULT_DEMO_USER.name,
      role: persona.role,
      roleTitle: persona.label,
    });
    setCrmRoles(persona.crmRoles);
    return true;
  };

  const fetchSession = async () => {
    try {
      setLoading(true);
      let baseUser = DEFAULT_DEMO_USER;
      let baseRoles = ["crm_admin", "sales_manager"];

      try {
        const res = await crmApi.getMe();
        if (res?.user) {
          baseUser = res.user;
          baseRoles = res.crmRoles?.length ? res.crmRoles : ["crm_admin", "sales_manager"];
        }
      } catch (err) {
        console.warn("CRM auth check using offline demo admin profile:", err.message);
      }

      setRealSession({ user: baseUser, crmRoles: baseRoles });

      // Respect persisted persona preview across navigation and reloads
      let savedPersonaKey = null;
      if (typeof window !== "undefined") {
        try {
          savedPersonaKey = localStorage.getItem(PERSONA_STORAGE_KEY);
        } catch (_) {}
      }

      if (savedPersonaKey && applyPersonaOverride(savedPersonaKey, baseUser)) {
        setError(null);
        return;
      }

      setActivePersonaKey(null);
      setUser(baseUser);
      setCrmRoles(baseRoles);
      setError(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSession();
  }, []);

  const switchPersona = (personaKey) => {
    const baseUser = realSession?.user || user || DEFAULT_DEMO_USER;
    if (!applyPersonaOverride(personaKey, baseUser)) return null;

    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(PERSONA_STORAGE_KEY, personaKey);
      } catch (_) {}
    }

    return PERSONA_BY_KEY[personaKey];
  };

  const resetPersona = () => {
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem(PERSONA_STORAGE_KEY);
      } catch (_) {}
    }
    setActivePersonaKey(null);
    if (realSession?.user) {
      setUser(realSession.user);
      setCrmRoles(realSession.crmRoles || ["crm_admin", "sales_manager"]);
    } else {
      setUser(DEFAULT_DEMO_USER);
      setCrmRoles(["crm_admin", "sales_manager"]);
    }
  };

  const permissions = useMemo(
    () => getPermissionsForUser(user, crmRoles),
    [user, crmRoles]
  );

  const isPersonaPreview = Boolean(
    activePersonaKey && activePersonaKey !== "sales_manager"
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        crmRoles,
        setUser,
        setCrmRoles,
        permissions,
        activePersonaKey: permissions.personaKey,
        isPersonaPreview,
        switchPersona,
        resetPersona,
        loading,
        error,
        isAuthenticated: !!user,
        refreshAuth: fetchSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
