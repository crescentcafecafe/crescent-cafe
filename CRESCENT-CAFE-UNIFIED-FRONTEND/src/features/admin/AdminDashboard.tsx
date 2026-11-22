"use client";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { usePage } from "@/features/portal/usePage";
import { useApi } from "@/lib/use-api";
import { Feedback } from "@/components/ui/ui";
import { RowSkeleton, useDelayedFlag } from "@/components/ui/Skeleton";
import { humanize, money } from "@/lib/format";
import type { AdminDashboard as Dashboard, RefundRow } from "@/lib/models";

type Row = { href: string; count: number; title: string; note: string };

export function AdminDashboard() {
  const page = usePage<Dashboard>("/admin/dashboard");
  const refunds = useApi<RefundRow[]>("/admin/refunds?limit=50", { live: true });
  const d = page.data;
  const showSkeleton = useDelayedFlag(page.status.loading && !d);
  const stuckRefunds = (refunds.data ?? []).filter((r) => r.status === "failed" || (r.status === "pending" && r.method === "cash")).length;
  const rows: Row[] = d ? [
    { href: "/admin/orders", count: d.pending_decisions ?? 0, title: "New orders to accept or decline", note: "Customers are waiting for you" },
    { href: "/admin/payments", count: d.pending_counter_payments ?? 0, title: "Cash waiting at the counter", note: "Confirm it when you receive it" },
    { href: "/admin/payments", count: stuckRefunds, title: "Refunds that need you", note: "Failed, or cash to hand back" },
  ] : [];
  const waiting = rows.filter((r) => r.count > 0);
  const states = Object.entries(d?.active_orders_by_status ?? {});

  if (page.status.loading && !d) return <div className="portal-list">{showSkeleton ? <RowSkeleton rows={3} /> : <div style={{ minHeight: 300 }} />}</div>;
  return (
    <div className="portal-list">
      <Feedback {...page.status} loading={false} />
      {!!d?.setup_warnings?.length && <div className="notice" role="status"><b>Finish setting up before taking live orders</b><ul>{d.setup_warnings.map((w) => <li key={w}>{w}</li>)}</ul><Link className="text-link" href="/admin/settings">Open Settings <ArrowRight size={14} aria-hidden="true" /></Link></div>}

      <section className="panel attention-panel" aria-label="Needs attention">
        <h2>Needs attention {waiting.length > 0 && <span className="count-badge">{waiting.reduce((n, r) => n + r.count, 0)}</span>}</h2>
        {d && waiting.length === 0 ? <p className="field-hint">All clear. Nothing is waiting for you.</p> : waiting.map((r) => <Link key={r.title} href={r.href} className="attention-row"><span className="attention-count">{r.count}</span><span><b>{r.title}</b><small>{r.note}</small></span><ArrowRight size={18} aria-hidden="true" /></Link>)}
      </section>

      <div className="kpi-grid three">
        <div className="stat-card"><small>Sales today</small><strong>{d ? money(d.sales_today_paise) : "—"}</strong></div>
        <div className="stat-card"><small>Orders today</small><strong>{d?.orders_placed_today ?? "—"}</strong></div>
        <div className="stat-card"><small>Deliveries now</small><strong>{d?.active_deliveries ?? "—"}</strong><span className="field-hint">{d?.available_riders ?? 0} riders free</span></div>
      </div>

      <details className="panel fold">
        <summary>Orders in progress ({states.reduce((n, [, c]) => n + Number(c), 0)})</summary>
        {states.map(([status, count]) => <div className="row-between" key={status}><span className="capitalize">{humanize(status)}</span><b>{count}</b></div>)}
        {!states.length && <p className="field-hint">No orders in progress.</p>}
        <Link href="/admin/orders" className="text-link">Open orders <ArrowRight size={14} aria-hidden="true" /></Link>
      </details>
      <div className="quick-links">
        <Link className="outline-button" href="/admin/orders">Orders</Link><Link className="outline-button" href="/admin/menu">Menu</Link><Link className="outline-button" href="/admin/riders">Riders</Link>
      </div>
    </div>
  );
}
