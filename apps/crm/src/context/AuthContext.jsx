"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { crmApi } from "@/lib/api";
import { getPermissionsForUser } from "@/lib/permissions";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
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
      request++;
      window.removeEventListener("focus", check);
      window.removeEventListener("crm-session-expired", check);
    };
  }, []);

  if (!session) return (
    <main className="min-h-screen grid place-items-center p-6">
      <div className="crm-panel p-6 space-y-4 text-center" role="status">
        <h1 className="font-bold">SkillYards CRM</h1>
        <p>{error || "Checking access…"}</p>
        {error && <button className="crm-btn-primary" onClick={() => location.reload()}>Retry</button>}
      </div>
    </main>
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
