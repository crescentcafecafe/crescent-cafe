"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { AUTH_EXPIRED, AUTH_UPDATED, session } from "@/lib/session";
import { clearApiCache } from "@/lib/use-api";
import type { Role, Session } from "@/lib/types";

type AuthContextValue = {
  role: Role | null; ready: boolean; token: string | null; mustChangePassword: boolean; markPasswordChanged: () => void;
  login: (role: Role, payload: Record<string, unknown>) => Promise<Session>;
  registerCustomer: (payload: Record<string, unknown>) => Promise<Session>;
  loginGoogle: (idToken: string) => Promise<Session>;
  logout: () => Promise<void>;
};
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [role, setRole] = useState<Role | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [ready, setReady] = useState(false);
  const sync = useCallback(() => {
    setToken(session.accessToken()); setRole(session.role()); setMustChangePassword(session.mustChangePassword());
  }, []);
  useEffect(() => {
    sync(); setReady(true);
    window.addEventListener(AUTH_UPDATED, sync);
    window.addEventListener(AUTH_EXPIRED, sync);
    return () => { window.removeEventListener(AUTH_UPDATED, sync); window.removeEventListener(AUTH_EXPIRED, sync); };
  }, [sync]);

  const login = useCallback(async (target: Role, payload: Record<string, unknown>) => {
    const endpoint = target === "admin" ? "/auth/admin/login" : target === "rider" ? "/auth/rider/login" : "/auth/customer/login";
    const next = await api<Session>(endpoint, { method: "POST", body: JSON.stringify(payload), retryAuth: false });
    if (next.role !== target) throw new Error("The backend returned an unexpected account role.");
    session.save(next); return next;
  }, []);
  const registerCustomer = useCallback(async (payload: Record<string, unknown>) => {
    const next = await api<Session>("/auth/customer/register", { method: "POST", body: JSON.stringify(payload), retryAuth: false });
    session.save(next); return next;
  }, []);
  const loginGoogle = useCallback(async (idToken: string) => {
    const next = await api<Session>("/auth/customer/google", { method: "POST", body: JSON.stringify({ id_token: idToken, device_label: "Crescent Cafe Web" }), retryAuth: false });
    session.save(next); return next;
  }, []);
  const markPasswordChanged = useCallback(() => { session.markPasswordChanged(); setMustChangePassword(false); }, []);
  const logout = useCallback(async () => {
    const installId = window.localStorage.getItem("cc_install_id");
    try { await api("/auth/logout", { method: "POST", body: JSON.stringify({ install_id: installId }), retryAuth: false }); } catch { /* clear local session even when offline */ }
    session.clear("logout"); clearApiCache();
    setRole(null); setToken(null); setMustChangePassword(false);
  }, []);
  const value = useMemo(() => ({ role, ready, token, mustChangePassword, markPasswordChanged, login, registerCustomer, loginGoogle, logout }), [role, ready, token, mustChangePassword, markPasswordChanged, login, registerCustomer, loginGoogle, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
