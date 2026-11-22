"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatDate, isoDate, moneyExact, paiseToRupees, rupeesToPaise } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { usePage } from "@/features/portal/usePage";
import { useDialogs } from "@/lib/dialogs";
import { Modal } from "@/components/ui/Modal";
import { DataTable, EmptyState, Feedback, Notice, Panel, StatusPill, type Column } from "@/components/ui/ui";
import type { CashLedger, CashSummary, CashSummaryRow } from "@/lib/models";

/** Cash riders hold from door-step collections: what they collected, handed over, and still owe the cafe. */
export function AdminCash() {
  const [day, setDay] = useState(isoDate(0));
  const page = usePage<CashSummary>(`/admin/cash/summary?start=${day}&end=${day}`);
  const dialogs = useDialogs();
  const [ledgerFor, setLedgerFor] = useState<CashSummaryRow | null>(null);
  const { act } = page;
  const rows = page.data?.riders ?? [];

  const handover = async (r: CashSummaryRow) => {
    const v = await dialogs.form({
      title: `Record cash handover from ${r.name}`, submitLabel: "Record handover",
      description: `${r.name} currently holds ${moneyExact(r.outstanding_paise)}. Record only cash you have physically received.`,
      fields: [
        { name: "amount", label: "Amount received (₹)", type: "money", required: true, defaultValue: paiseToRupees(r.outstanding_paise) },
        { name: "note", label: "Note (optional)", maxLength: 300 },
      ],
      validate: (values) => { const p = rupeesToPaise(values.amount); return p !== null && p > r.outstanding_paise ? `The rider only holds ${moneyExact(r.outstanding_paise)}.` : null; },
    });
    if (v) await act.run(() => api(`/admin/riders/${r.rider_id}/cash-handover`, { method: "POST", body: JSON.stringify({ amount_paise: rupeesToPaise(v.amount), note: v.note || null }) }), "Handover recorded.");
  };

  const columns: Array<Column<CashSummaryRow>> = [
    { header: "Rider", cell: (r) => <><b>{r.name}</b><br /><small className="muted">{r.phone}</small></> },
    { header: "Collected today", cell: (r) => moneyExact(r.collected_in_period_paise ?? 0) },
    { header: "Collected (all time)", cell: (r) => moneyExact(r.collected_paise) },
    { header: "Handed over", cell: (r) => moneyExact(r.handed_over_paise) },
    { header: "Reversed", cell: (r) => moneyExact(r.reversed_paise) },
    { header: "Amount held", cell: (r) => <b>{moneyExact(r.outstanding_paise)}</b> },
    { header: "Actions", cell: (r) => <span className="action-row"><button className="small-button primary" disabled={act.busy || r.outstanding_paise <= 0} onClick={() => void handover(r)}>Record handover</button><button className="small-button" onClick={() => setLedgerFor(r)}>Ledger</button></span> },
  ];
  return (
    <>
      <Panel title="Rider cash" actions={<div className="field" style={{ margin: 0 }}><label className="sr-only" htmlFor="cash-day">Day</label><input id="cash-day" type="date" className="input" value={day} max={isoDate(0)} onChange={(e) => e.target.value && setDay(e.target.value)} /></div>}>
        <Feedback {...page.status} />
        <div className="stats-grid"><div className="stat-card"><small>Total cash held by riders</small><strong>{moneyExact(page.data?.total_outstanding_paise ?? 0)}</strong></div></div>
        <Notice>The ledger is append-only. A handover lowers what a rider owes; it never edits past entries. Reversing a cash payment (Payments page) adds a reversal row.</Notice>
        {rows.length ? <DataTable caption="Cash held by riders" columns={columns} rows={rows} rowKey={(r) => r.rider_id} /> : !page.status.loading && <EmptyState title="No riders yet">Add riders first. Cash collected at the door will be tracked here.</EmptyState>}
      </Panel>
      {ledgerFor && <LedgerDialog rider={ledgerFor} onClose={() => setLedgerFor(null)} />}
    </>
  );
}

function LedgerDialog({ rider, onClose }: { rider: CashSummaryRow; onClose: () => void }) {
  const [offset, setOffset] = useState(0); const size = 20;
  const ledger = useApi<CashLedger>(`/admin/riders/${rider.rider_id}/cash-ledger?limit=${size}&offset=${offset}`);
  const d = ledger.data;
  return (
    <Modal title={`${rider.name} · cash ledger`} onClose={onClose}>
      <Feedback loading={ledger.loading} error={ledger.error} />
      {d && <>
        <p><b>Currently holding: {moneyExact(d.outstanding_paise)}</b></p>
        {d.items.length ? <DataTable caption="Cash ledger" rowKey={(e) => String(e.id)} rows={d.items} columns={[
          { header: "When", cell: (e) => formatDate(e.created_at) },
          { header: "Type", cell: (e) => <StatusPill value={e.entry_type === "collected" ? "pending" : e.entry_type === "handover" ? "paid" : "refunded"} /> },
          { header: "Entry", cell: (e) => e.entry_type },
          { header: "Amount", cell: (e) => moneyExact(e.amount_paise) },
          { header: "Note", cell: (e) => e.note || "—" },
        ]} /> : <p className="muted">No cash entries yet.</p>}
        {d.total > size && <div className="action-row" style={{ justifyContent: "space-between", marginTop: 10 }}>
          <button className="small-button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - size))}>Newer</button>
          <span className="muted" style={{ fontSize: 13 }}>{offset + 1}–{Math.min(offset + size, d.total)} of {d.total}</span>
          <button className="small-button" disabled={offset + size >= d.total} onClick={() => setOffset(offset + size)}>Older</button>
        </div>}
      </>}
    </Modal>
  );
}
