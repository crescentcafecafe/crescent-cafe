"use client";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { useDialogs } from "@/lib/dialogs";
import { EmptyState, Feedback, Panel } from "@/components/ui/ui";
import type { AuthSessionRow } from "@/lib/models";

/** Devices currently signed in to this account, with the option to sign any of them (or all of them) out. */
export function SessionsPanel({ afterSignOutPath = "/" }: { afterSignOutPath?: string }) {
  const sessions = useApi<AuthSessionRow[]>("/auth/sessions");
  const act = useAction(() => sessions.reload());
  const dialogs = useDialogs();
  const auth = useAuth();
  const router = useRouter();
  const rows = sessions.data ?? [];

  const revoke = async (s: AuthSessionRow) => {
    const ok = await dialogs.confirm({ title: s.current ? "Sign out of this device?" : "Sign this device out?", message: s.current ? "You will need to sign in again here." : `${s.device_label || "That device"} will be signed out.`, confirmLabel: "Sign out", danger: true });
    if (!ok) return;
    if (s.current) { await auth.logout(); router.replace(afterSignOutPath); return; }
    await act.run(() => api(`/auth/sessions/${s.id}`, { method: "DELETE" }), "Device signed out.");
  };
  const all = async () => {
    const ok = await dialogs.confirm({ title: "Sign out everywhere?", message: "Every device, including this one, is signed out. Use this if you lost a phone or think someone else has your password.", confirmLabel: "Sign out everywhere", danger: true });
    if (!ok) return;
    const done = await act.run(() => api("/auth/logout-all", { method: "POST" }));
    if (done) { await auth.logout(); router.replace(afterSignOutPath); }
  };
  return (
    <Panel title="Signed-in devices" count={rows.length} actions={<button className="small-button danger" disabled={act.busy || !rows.length} onClick={() => void all()}>Sign out everywhere</button>}>
      <Feedback loading={sessions.loading && !sessions.data} busy={act.busy} error={sessions.error || act.error} success={act.success} />
      {rows.length ? rows.map((s) => (
        <div className="row-between" key={s.id}>
          <span><b>{s.device_label || "Unknown device"}</b>{s.current && <span className="status-pill" style={{ marginLeft: 8 }}>This device</span>}<small className="muted block">Signed in {formatDate(s.created_at)}{s.last_used_at ? ` · last active ${formatDate(s.last_used_at)}` : ""}{s.ip ? ` · ${s.ip}` : ""}</small></span>
          <button className="small-button" disabled={act.busy} onClick={() => void revoke(s)}>Sign out</button>
        </div>)) : !sessions.loading && <EmptyState title="No active sessions" />}
    </Panel>
  );
}
