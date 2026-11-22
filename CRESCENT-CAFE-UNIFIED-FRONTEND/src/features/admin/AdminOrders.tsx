"use client";
import { useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { api, messageOf } from "@/lib/api";
import { formatDate, humanize, money } from "@/lib/format";
import { useDialogs } from "@/lib/dialogs";
import { usePage } from "@/features/portal/usePage";
import { DataTable, EmptyState, Feedback, Panel, StatusPill, type Column } from "@/components/ui/ui";
import { AdminOrderDetail } from "@/features/admin/AdminOrderDetail";
import { AdminWalkIn } from "@/features/admin/AdminWalkIn";
import type { AdminOrder, AdminRider, Paginated } from "@/lib/models";

const NEEDS_DECISION = ["placed", "payment_verified"];
const IN_PROGRESS = ["accepted", "preparing", "ready", "picked_up", "out_for_delivery"];
const FILTERS = [["all", "All"], ["decision", "Needs decision"], ["active", "In progress"], ["done", "Finished"]] as const;
type FilterId = (typeof FILTERS)[number][0];

function matches(filter: FilterId, status: string) {
  if (filter === "decision") return NEEDS_DECISION.includes(status);
  if (filter === "active") return IN_PROGRESS.includes(status);
  if (filter === "done") return !NEEDS_DECISION.includes(status) && !IN_PROGRESS.includes(status);
  return true;
}

export function AdminOrders() {
  const page = usePage<Paginated<AdminOrder>>("/admin/orders?limit=70");
  const dialogs = useDialogs();
  const { act } = page;
  const [filter, setFilter] = useState<FilterId>("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [walkIn, setWalkIn] = useState(false);
  const orders = useMemo(() => page.data?.items ?? [], [page.data]);
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const rank = (st: string) => (NEEDS_DECISION.includes(st) ? 0 : IN_PROGRESS.includes(st) ? 1 : 2);
    return orders.filter((o) => matches(filter, o.status) && (!q || `${o.order_number} ${o.customer_name ?? ""} ${o.customer_phone ?? ""}`.toLowerCase().includes(q)))
      .sort((a, b) => rank(a.status) - rank(b.status) || b.created_at.localeCompare(a.created_at));
  }, [orders, filter, query]);

  const post = (o: AdminOrder, action: string, body: unknown, message: string) =>
    act.run(() => api(`/admin/orders/${o.id}/${action}`, { method: "POST", ...(body ? { body: JSON.stringify(body) } : {}) }), message);

  const reject = async (o: AdminOrder) => {
    const v = await dialogs.form({ title: `Reject order ${o.order_number}`, description: "The customer is told the reason you give here.", submitLabel: "Reject order", danger: true, fields: [{ name: "reason", label: "Reason", type: "textarea", required: true, maxLength: 300 }] });
    if (v) await post(o, "reject", { reason: v.reason }, "Order rejected.");
  };

  const assign = async (o: AdminOrder) => {
    try {
      const riders = await api<AdminRider[]>("/admin/riders?active=true&available=true");
      if (!riders.length) { act.setError("No active, available riders right now."); return; }
      const v = await dialogs.form({ title: `Assign rider to ${o.order_number}`, submitLabel: "Assign rider", fields: [{ name: "rider", label: "Rider", type: "select", required: true, options: riders.map((r) => ({ value: r.id, label: `${r.name} (${r.phone})` })) }] });
      if (v) await post(o, "assign", { rider_id: v.rider }, "Rider assigned.");
    } catch (e) { act.setError(messageOf(e)); }
  };

  const columns: Array<Column<AdminOrder>> = [
    { header: "Order", cell: (o) => <><button className="text-link" onClick={() => setOpenId(o.id)} aria-label={`Open order ${o.order_number}`}><b>{o.order_number}</b></button><br /><small className="muted">{formatDate(o.created_at)}</small></> },
    { header: "Customer", cell: (o) => <>{o.customer_name || "Walk-in"}<br /><small>{o.customer_phone}</small></> },
    { header: "Type", cell: (o) => <span className="capitalize">{humanize(o.order_type)}</span> },
    { header: "Total", cell: (o) => money(o.total_paise) },
    { header: "Payment", cell: (o) => <StatusPill value={o.payment_status} /> },
    { header: "Status", cell: (o) => <StatusPill value={o.status} /> },
    { header: "Actions", cell: (o) => (
      <div className="action-row">
        {NEEDS_DECISION.includes(o.status) && <>
          <button className="small-button primary" disabled={act.busy} onClick={() => void post(o, "accept", null, "Order accepted.")}>Accept</button>
          <button className="small-button danger" disabled={act.busy} onClick={() => void reject(o)}>Reject</button>
        </>}
        {o.status === "accepted" && <button className="small-button primary" disabled={act.busy} onClick={() => void post(o, "status", { status: "preparing" }, "Order moved to preparing.")}>Start prep</button>}
        {o.status === "preparing" && <button className="small-button primary" disabled={act.busy} onClick={() => void post(o, "status", { status: "ready" }, "Order marked ready.")}>Mark ready</button>}
        {o.status === "ready" && o.order_type !== "delivery" && <button className="small-button primary" disabled={act.busy} onClick={() => void post(o, "status", { status: "completed" }, "Order completed.")}>Served / collected</button>}
        <button className="small-button" onClick={() => setOpenId(o.id)}>Details</button>
        {o.status === "ready" && o.order_type === "delivery" && <button className="small-button primary" disabled={act.busy} onClick={() => void assign(o)}>Assign rider</button>}
      </div>
    ) },
  ];

  return (
    <Panel title="Orders" count={page.data?.total ?? orders.length} actions={<span className="action-row"><button className="small-button primary" onClick={() => setWalkIn(true)}>+ Walk-in order</button><button className="outline-button" onClick={page.reload}><RefreshCw size={14} aria-hidden="true" /> Refresh</button></span>}>
      <Feedback {...page.status} />
      <div className="filter-row">
        <div className="chip-group" role="group" aria-label="Filter orders by stage">
          {FILTERS.map(([id, label]) => <button key={id} className={`chip ${filter === id ? "active" : ""}`} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}{id !== "all" && <span className="chip-count">{orders.filter((o) => matches(id, o.status)).length}</span>}</button>)}
        </div>
        <input className="input filter-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search order, name or phone" aria-label="Search orders" />
      </div>
      {rows.length === 0 ? <EmptyState title={orders.length ? "No orders match this filter" : "No orders yet"}>New orders appear here instantly.</EmptyState> : <DataTable caption="Orders" columns={columns} rows={rows} rowKey={(o) => o.id} />}
      <p className="muted small-note">New orders that need a decision are shown first. Delivery orders are completed by the rider.</p>
      {openId && <AdminOrderDetail id={openId} onClose={() => setOpenId(null)} onChanged={page.reload} />}
      {walkIn && <AdminWalkIn onClose={() => setWalkIn(false)} onCreated={(n) => { setWalkIn(false); act.setSuccess(`Walk-in order ${n} created.`); page.reload(); }} />}
    </Panel>
  );
}
