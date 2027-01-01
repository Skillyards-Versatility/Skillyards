"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { crmApi } from "@/lib/api";
import { getPermissionsForUser } from "@/lib/permissions";
import { CrmAccessFallback } from "@/components/layout/CrmSplashScreen";

const AuthContext = createContext(null);
const LOADER_MIN_DURATION_MS = 2200;

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [error, setError] = useState(null);
  const [minDelayDone, setMinDelayDone] = useState(false);

  useEffect(() => {
    const splashTimer = setTimeout(() => {
      setMinDelayDone(true);
    }, LOADER_MIN_DURATION_MS);

    let request = 0;
    async function check() {
      const current = ++request;
      try {
        const result = await crmApi.getMe();
        if (!result?.user?.id || !Array.isArray(result.crmRoles)) throw new Error("Invalid session");
        if (request === current) {
          setSession(result);
          setError(null);
        }
      } catch (err) {
        if (request === current) {
          setSession(null);
          setError(err.status === 401 ? "Sign in through Admin to use CRM."
            : err.status === 403 ? "Your account does not have CRM access."
            : "CRM service unavailable. Please retry.");
        }
      }
    }
    check();
    window.addEventListener("focus", check);
    window.addEventListener("crm-session-expired", check);
    return () => {
      clearTimeout(splashTimer);
      request++;
      window.removeEventListener("focus", check);
      window.removeEventListener("crm-session-expired", check);
    };
  }, []);

  if (!minDelayDone || !session) return (
    <CrmAccessFallback
      error={minDelayDone ? error : null}
      onRetry={() => location.reload()}
    />
  );

  const { user, crmRoles } = session;
  const permissions = getPermissionsForUser(user, crmRoles);
  return (
    <AuthContext.Provider key={JSON.stringify([user.id, user.role, crmRoles])}
      value={{ user, crmRoles, permissions, isAuthenticated: true, loading: false }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
