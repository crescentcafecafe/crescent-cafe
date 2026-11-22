"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatDate, humanize } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { DataTable, EmptyState, Feedback, Panel, StatusPill } from "@/components/ui/ui";
import type { AuditRow, JobRow, WebhookEventRow } from "@/lib/models";

const TABS = [["audit", "Audit log"], ["jobs", "Background jobs"], ["webhooks", "Payment webhooks"]] as const;
type Tab = (typeof TABS)[number][0];

/** Read-only operations tools: who changed what, failed background jobs, and payment-provider webhook deliveries. */
export function AdminSystem() {
  const [tab, setTab] = useState<Tab>("audit");
  return (
    <div className="portal-list">
      <div className="chip-group" role="tablist" aria-label="System tools">
        {TABS.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} className={`chip ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>{label}</button>)}
      </div>
      {tab === "audit" && <AuditLog />}
      {tab === "jobs" && <Jobs />}
      {tab === "webhooks" && <Webhooks />}
    </div>
  );
}

const PAGE = 50;

function AuditLog() {
  const [entity, setEntity] = useState(""); const [action, setAction] = useState(""); const [offset, setOffset] = useState(0);
  const qs = `limit=${PAGE}&offset=${offset}${entity ? `&entity_type=${encodeURIComponent(entity)}` : ""}${action ? `&action=${encodeURIComponent(action.trim())}` : ""}`;
  const list = useApi<AuditRow[]>(`/admin/audit-logs?${qs}`);
  const rows = list.data ?? [];
  return (
    <Panel title="Audit log" count={rows.length} actions={<span className="action-row">
      <select className="input" aria-label="Filter by record type" value={entity} onChange={(e) => { setEntity(e.target.value); setOffset(0); }}>
        <option value="">All records</option>{["order", "payment", "refund", "table", "offer", "coupon", "rider", "customer", "menu_item", "settings"].map((t) => <option key={t} value={t}>{humanize(t)}</option>)}
      </select>
      <input className="input" type="search" aria-label="Exact action, e.g. order.cancelled" placeholder="Exact action, e.g. order.cancelled" value={action} onChange={(e) => { setAction(e.target.value); setOffset(0); }} />
    </span>}>
      <Feedback loading={list.loading} error={list.error} />
      {rows.length ? <DataTable caption="Audit log" rows={rows} rowKey={(r) => String(r.id)} columns={[
        { header: "When", cell: (r) => formatDate(r.created_at) },
        { header: "Who", cell: (r) => humanize(r.actor_role) || "system" },
        { header: "Action", cell: (r) => <b>{r.action}</b> },
        { header: "Record", cell: (r) => <>{humanize(r.entity_type)}<br /><small className="muted">{r.entity_id ? String(r.entity_id).slice(0, 8) : ""}</small></> },
        { header: "Details", cell: (r) => (r.before || r.after) ? <details><summary className="muted small-note">View</summary><pre className="code-block">{JSON.stringify({ before: r.before ?? undefined, after: r.after ?? undefined }, null, 2)}</pre></details> : "—" },
      ]} /> : !list.loading && <EmptyState title="No entries match" />}
      <div className="action-row" style={{ justifyContent: "flex-end", marginTop: 12 }}>
        <button className="small-button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>Newer</button>
        <button className="small-button" disabled={rows.length < PAGE} onClick={() => setOffset(offset + PAGE)}>Older</button>
      </div>
    </Panel>
  );
}

function Jobs() {
  const [status, setStatus] = useState("failed");
  const list = useApi<JobRow[]>(`/admin/jobs?limit=100${status ? `&status=${status}` : ""}`, { live: true });
  const act = useAction(() => list.reload());
  const rows = list.data ?? [];
  return (
    <Panel title="Background jobs" count={rows.length} actions={
      <select className="input" aria-label="Filter jobs by status" value={status} onChange={(e) => setStatus(e.target.value)}>
        {[["failed", "Failed"], ["pending", "Waiting"], ["running", "Running"], ["done", "Finished"], ["", "All"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>}>
      <Feedback loading={list.loading} busy={act.busy} error={list.error || act.error} success={act.success} />
      {rows.length ? <DataTable caption="Background jobs" rows={rows} rowKey={(j) => j.id} columns={[
        { header: "Job", cell: (j) => <b>{humanize(j.kind)}</b> }, { header: "Status", cell: (j) => <StatusPill value={j.status} /> },
        { header: "Tries", cell: (j) => `${j.attempts}/${j.max_attempts}` }, { header: "Created", cell: (j) => formatDate(j.created_at) },
        { header: "Last error", cell: (j) => (j.last_error ? <small className="muted">{j.last_error.slice(0, 160)}</small> : "—") },
        { header: "Action", cell: (j) => (j.status === "failed" ? <button className="small-button primary" disabled={act.busy} onClick={() => void act.run(() => api(`/admin/jobs/${j.id}/retry`, { method: "POST" }), "Job queued to run again.")}>Retry</button> : null) },
      ]} /> : !list.loading && <EmptyState title="Nothing here">{status === "failed" ? "No failed jobs. Notifications, e-mails and webhooks are running fine." : "No jobs in this state."}</EmptyState>}
    </Panel>
  );
}

function Webhooks() {
  const [status, setStatus] = useState("");
  const list = useApi<WebhookEventRow[]>(`/admin/webhook-events?limit=100${status ? `&status=${status}` : ""}`, { live: true });
  const rows = list.data ?? [];
  return (
    <Panel title="Payment webhooks" count={rows.length} actions={
      <select className="input" aria-label="Filter webhooks by status" value={status} onChange={(e) => setStatus(e.target.value)}>
        {[["", "All"], ["processed", "Processed"], ["failed", "Failed"], ["ignored", "Ignored"], ["received", "Received"]].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>}>
      <Feedback loading={list.loading} error={list.error} />
      {rows.length ? <DataTable caption="Payment webhooks" rows={rows} rowKey={(w) => w.id} columns={[
        { header: "Received", cell: (w) => formatDate(w.created_at) }, { header: "Provider", cell: (w) => humanize(w.gateway) },
        { header: "Event", cell: (w) => w.event_type || "—" }, { header: "Status", cell: (w) => <StatusPill value={w.status} /> },
        { header: "Error", cell: (w) => (w.error ? <small className="muted">{w.error.slice(0, 160)}</small> : "—") },
      ]} /> : !list.loading && <EmptyState title="No webhook events yet">Events from Razorpay or Cashfree appear here once payments are made.</EmptyState>}
      <p className="muted small-note">A failed webhook is retried by the provider. Use Payments → Check with provider to refresh one payment by hand.</p>
    </Panel>
  );
}
