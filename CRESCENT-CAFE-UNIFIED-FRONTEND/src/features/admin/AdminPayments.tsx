"use client";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { api, idempotencyKey } from "@/lib/api";
import { formatDate, humanize, money, paiseToRupees, rupeesToPaise } from "@/lib/format";
import { GROUPS, moreActions, orderNumberByPayment, primaryAction, refundOrderLabel, refundable, statusGroup } from "@/lib/payment-actions";
import type { StatusGroup } from "@/lib/payment-actions";
import { useDialogs } from "@/lib/dialogs";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { Feedback, StatusPill } from "@/components/ui/ui";
import { RowSkeleton, useDelayedFlag } from "@/components/ui/Skeleton";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorSummary, focusField, TextAreaField, TextField } from "@/components/ui/Field";
import type { CounterPayment, Paginated, PaymentRow, RefundRow } from "@/lib/models";

export function AdminPayments() {
  const list = useApi<Paginated<PaymentRow>>("/admin/payments?limit=70", { live: true });
  const pending = useApi<CounterPayment[]>("/admin/payments/counter-pending", { live: true });
  const refundList = useApi<RefundRow[]>("/admin/refunds?limit=50", { live: true });
  const act = useAction(() => { list.reload(); pending.reload(); refundList.reload(); });
  const dialogs = useDialogs();
  const rows = useMemo(() => list.data?.items ?? [], [list.data]);
  const cash = pending.data ?? []; const refunds = refundList.data ?? [];
  const [group, setGroup] = useState<"all" | StatusGroup>("all");
  const [search, setSearch] = useState("");
  const [refunding, setRefunding] = useState<PaymentRow | null>(null);
  const [moreFor, setMoreFor] = useState<PaymentRow | null>(null);
  const showSkeleton = useDelayedFlag(list.loading && !list.data);
  const numbers = useMemo(() => orderNumberByPayment(rows), [rows]);

  const q = search.trim().toLowerCase();
  const visible = rows.filter((p) => (group === "all" || statusGroup(p.status) === group) && (!q || (p.order_number ?? "").toLowerCase().includes(q)));
  const needsRefundAction = refunds.filter((r) => r.status === "failed" || (r.status === "pending" && r.method === "cash"));
  const attention = cash.length + needsRefundAction.length;

  const confirmCash = async (p: CounterPayment) => {
    const v = await dialogs.form({ title: `Confirm cash for ${p.order_number}`, submitLabel: "Confirm payment", fields: [{ name: "amount", label: "Amount received (₹)", type: "money", required: true, defaultValue: paiseToRupees(p.amount_paise) }] });
    if (v) await act.run(() => api(`/admin/payments/${p.id}/confirm-cash`, { method: "POST", body: JSON.stringify({ amount_received_paise: rupeesToPaise(v.amount) }) }), "Cash payment confirmed.");
  };
  const sync = (p: PaymentRow) => act.run(() => api(`/admin/payments/${p.id}/sync`, { method: "POST" }), "Payment status refreshed.");
  const reverseCash = async (p: PaymentRow) => {
    const v = await dialogs.form({ title: `Reverse cash payment for ${p.order_number ?? "order"}`, submitLabel: "Reverse payment", danger: true, description: "Use only when cash was confirmed by mistake. This is recorded in the audit log.", fields: [{ name: "reason", label: "Reason", required: true, maxLength: 300 }] });
    if (v) await act.run(() => api(`/admin/payments/${p.id}/reverse-cash`, { method: "POST", body: JSON.stringify({ reason: v.reason }) }), "Cash payment reversed.");
  };
  const retryRefund = (r: RefundRow) => act.run(() => api(`/admin/refunds/${r.id}/retry`, { method: "POST" }), "Refund retried. It stays pending until the provider confirms it.");
  const confirmCashRefund = async (r: RefundRow) => {
    const ok = await dialogs.confirm({ title: `Cash of ${money(r.amount_paise)} handed back?`, message: "Confirm only after the customer has received the cash.", confirmLabel: "Yes, cash returned" });
    if (ok) await act.run(() => api(`/admin/refunds/${r.id}/confirm-cash`, { method: "POST" }), "Cash refund confirmed.");
  };
  const refundAction = (r: RefundRow) => r.status === "failed" ? <button type="button" className="small-button primary" disabled={act.busy} onClick={() => void retryRefund(r)}>Retry refund</button> : r.status === "pending" && r.method === "cash" ? <button type="button" className="small-button primary" disabled={act.busy} onClick={() => void confirmCashRefund(r)}>Cash handed back</button> : null;

  return (
    <div className="portal-list">
      <Feedback loading={false} busy={act.busy} error={list.error || pending.error || refundList.error || act.error} success={act.success} />

      <section className="panel attention-panel" aria-label="Needs attention">
        <h2>Needs attention {attention > 0 && <span className="count-badge">{attention}</span>}</h2>
        {attention === 0 ? <p className="field-hint">All clear. Nothing is waiting for you.</p> : <>
          {cash.map((p) => <div className="option-row" key={p.id}><span><b>{p.order_number}</b><small className="muted" style={{ display: "block" }}>Cash waiting at the counter · {money(p.amount_paise)}</small></span><button type="button" className="small-button primary big" disabled={act.busy} onClick={() => void confirmCash(p)}>Confirm cash</button></div>)}
          {needsRefundAction.map((r) => { const o = refundOrderLabel(r, numbers); return <div className="option-row" key={r.id}><span><b>{o.label}</b><small className="muted" style={{ display: "block" }}>{r.status === "failed" ? `Refund of ${money(r.amount_paise)} failed${r.failure_reason ? `: ${r.failure_reason}` : ""}` : `Cash refund of ${money(r.amount_paise)} to hand back`}</small></span>{refundAction(r)}</div>; })}
        </>}
      </section>

      <section aria-label="Payments">
        <div className="admin-toolbar"><h2 style={{ margin: 0, fontSize: 18 }}>Payments <small className="muted">({list.data?.total ?? rows.length})</small></h2>
          <div className="searchbar compact"><Search size={20} aria-hidden="true" /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find an order number" aria-label="Find an order number" />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={20} /></button>}</div></div>
        <nav className="chip-bar flat" aria-label="Filter payments">{GROUPS.map((g) => <button key={g.id} type="button" className={`chip${group === g.id ? " active" : ""}`} aria-pressed={group === g.id} onClick={() => setGroup(g.id)}>{g.label}</button>)}</nav>
        {list.loading && !list.data ? (showSkeleton ? <RowSkeleton rows={4} /> : <div style={{ minHeight: 240 }} />)
          : visible.length === 0 ? <div className="empty-state"><strong>{rows.length === 0 ? "No payments yet" : "No payments match"}</strong>{rows.length === 0 ? "Payments appear here when customers order." : "Try another filter or order number."}</div>
          : <ul className="pay-list">{visible.map((p) => { const main = primaryAction(p); const extra = moreActions(p); return (
            <li key={p.id} className="pay-card">
              <div className="pay-head"><b>{p.order_number || `Order ${p.order_id.slice(0, 8)}`}</b><span>{money(p.amount_paise)}</span></div>
              <div className="pay-meta"><StatusPill value={p.status} /><span className="muted">{humanize(p.gateway || p.method || "")}</span>{(p.refunded_paise ?? 0) > 0 && <span className="muted">Refunded {money(p.refunded_paise)}</span>}</div>
              <div className="pay-actions">
                {main.kind === "refund" && <button type="button" className="small-button primary" disabled={act.busy} onClick={() => setRefunding(p)}>{main.label}</button>}
                {main.kind === "check" && <button type="button" className="small-button primary" disabled={act.busy} onClick={() => void sync(p)}>{main.label}</button>}
                {extra.length > 0 && <button type="button" className="small-button" onClick={() => setMoreFor(p)}>More</button>}
                {main.note && <small className="field-hint">{main.note}</small>}
              </div>
            </li>); })}</ul>}
      </section>

      <section aria-label="Refunds">
        <h2 style={{ margin: "4px 0 10px", fontSize: 18 }}>Refunds <small className="muted">({refunds.length})</small></h2>
        {refunds.length === 0 ? <p className="field-hint">No refunds have been requested.</p> : <ul className="pay-list">{refunds.map((r) => { const o = refundOrderLabel(r, numbers); return (
          <li key={r.id} className="pay-card"><div className="pay-head"><b>{o.label}</b><span>{money(r.amount_paise)}</span></div>
            <div className="pay-meta"><StatusPill value={r.status} /><span className="muted">{humanize(r.method ?? "")}</span><span className="muted">{formatDate(r.created_at)}</span></div>
            {r.reason && <p className="muted" style={{ margin: "6px 0 0" }}>{r.reason}</p>}
            {r.failure_reason && <small className="field-error">{r.failure_reason}</small>}
            {refundAction(r) && <div className="pay-actions">{refundAction(r)}</div>}
          </li>); })}</ul>}
        <p className="field-hint">A refund stays “Pending” until the payment provider confirms it.</p>
      </section>

      {refunding && <RefundSheet payment={refunding} busy={act.busy} onClose={() => setRefunding(null)} onSubmit={async (reason, amount) => {
        const key = idempotencyKey();
        const ok = await act.run(() => api(`/admin/payments/${refunding.id}/refunds`, { method: "POST", headers: { "Idempotency-Key": key }, body: JSON.stringify({ reason, ...(amount !== null ? { amount_paise: amount } : {}) }) }), "Refund requested. It may stay pending until the provider confirms it.");
        if (ok) setRefunding(null);
      }} />}

      <Sheet open={moreFor !== null} title={moreFor ? `More for ${moreFor.order_number ?? "this payment"}` : ""} onClose={() => setMoreFor(null)}>
        {moreFor && moreActions(moreFor).map((a) => <button key={a.id} type="button" className={`choice-card${a.danger ? " danger" : ""}`} disabled={act.busy} onClick={() => { const p = moreFor; setMoreFor(null); void (a.id === "check" ? sync(p) : reverseCash(p)); }}><span><b>{a.label}</b></span></button>)}
      </Sheet>
    </div>
  );
}

function RefundSheet({ payment, busy, onClose, onSubmit }: { payment: PaymentRow; busy: boolean; onClose: () => void; onSubmit: (reason: string, amountPaise: number | null) => Promise<void> }) {
  const left = refundable(payment);
  const [reason, setReason] = useState(""); const [amount, setAmount] = useState(paiseToRupees(left));
  const [errors, setErrors] = useState<{ reason?: string; amount?: string }>({});
  const submit = async () => {
    const e: { reason?: string; amount?: string } = {};
    if (reason.trim().length < 3) e.reason = "Tell us why you are refunding, in a few words.";
    const paise = rupeesToPaise(amount);
    if (paise === null || paise <= 0) e.amount = "Enter the amount in rupees."; else if (paise > left) e.amount = `You can refund at most ${money(left)}.`;
    setErrors(e);
    const first = (["reason", "amount"] as const).find((k) => e[k]);
    if (first) { focusField(`rf-${first}`); return; }
    await onSubmit(reason.trim(), paise === left ? null : paise);
  };
  return <Sheet open title={`Refund ${payment.order_number ?? "payment"}`} onClose={onClose} footer={<><button type="button" className="outline-button" onClick={onClose}>Cancel</button><button type="button" className="gold-button danger-fill" disabled={busy} onClick={() => void submit()}>{busy ? "Working…" : `Refund ${money(rupeesToPaise(amount) ?? left)}`}</button></>}>
    <ErrorSummary items={[{ id: "rf-reason", message: errors.reason }, { id: "rf-amount", message: errors.amount }]} />
    <p className="field-hint" style={{ margin: 0 }}>Paid {money(payment.amount_paise)}. Already refunded {money(payment.refunded_paise)}. You can refund up to {money(left)}.</p>
    <TextAreaField id="rf-reason" label="Reason" value={reason} maxLength={300} onChange={(e) => { setReason(e.target.value); setErrors((p) => ({ ...p, reason: undefined })); }} error={errors.reason} />
    <TextField id="rf-amount" label="Refund amount (₹)" inputMode="decimal" value={amount} onChange={(e) => { setAmount(e.target.value); setErrors((p) => ({ ...p, amount: undefined })); }} error={errors.amount} hint="It starts as everything that is left. Change it for a part refund." />
  </Sheet>;
}
