"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { formatDate, humanize, money } from "@/lib/format";
import { useDialogs } from "@/lib/dialogs";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { Modal } from "@/components/ui/Modal";
import { QrImage, QrPrintSheet, qrPngDataUrl, type StickerItem } from "@/components/QrSticker";
import { DataTable, EmptyState, Feedback, Panel, StatusPill, type Column } from "@/components/ui/ui";
import type { AdminOrder, QrIssue, TableRow, TableSessionRow } from "@/lib/models";

const stickerOf = (q: QrIssue): StickerItem => ({ key: q.qr_token_id, title: q.label ? `${q.label} · Table ${q.table_number}` : `Table ${q.table_number}`, subtitle: q.area ?? undefined, url: q.url });

export function AdminTables() {
  const tables = useApi<TableRow[]>("/admin/tables", { live: true });
  const sessions = useApi<TableSessionRow[]>("/admin/table-sessions?status=open", { live: true });
  const act = useAction(() => { tables.reload(); sessions.reload(); });
  const dialogs = useDialogs();
  const [issued, setIssued] = useState<QrIssue | null>(null);
  const [printItems, setPrintItems] = useState<StickerItem[] | null>(null);
  const [viewSession, setViewSession] = useState<TableSessionRow | null>(null);
  const rows = tables.data ?? []; const open = sessions.data ?? [];

  const fields = (t?: TableRow) => [
    { name: "number", label: "Table number / name", required: true, maxLength: 20, defaultValue: t?.number ?? "" },
    { name: "label", label: "Label (optional)", placeholder: "Window seat", maxLength: 80, defaultValue: t?.label ?? "" },
    { name: "area", label: "Area (optional)", placeholder: "Ground floor", maxLength: 80, defaultValue: t?.area ?? "" },
    { name: "capacity", label: "Seats (optional)", type: "number" as const, min: 1, max: 200, defaultValue: t?.capacity ? String(t.capacity) : "" },
  ];
  const create = async () => {
    const v = await dialogs.form({ title: "Add table", submitLabel: "Create table", fields: [...fields(),
      { name: "pin", label: "Table PIN (optional)", help: "If set, guests must type this PIN after scanning. 3–12 characters.", maxLength: 12 }] });
    if (!v) return;
    if (v.pin && v.pin.trim().length < 3) { act.setError("A table PIN needs at least 3 characters."); return; }
    await act.run(() => api("/admin/tables", { method: "POST", body: JSON.stringify({ number: v.number.trim(), label: v.label || null, area: v.area || null, capacity: v.capacity ? Number(v.capacity) : null, pin: v.pin?.trim() || null }) }), "Table created. Generate its QR code next.");
  };
  const edit = async (t: TableRow) => {
    const v = await dialogs.form({ title: `Edit table ${t.number}`, fields: [...fields(t),
      { name: "pin", label: "New PIN (optional)", help: t.has_pin ? "Leave blank to keep the current PIN." : "Leave blank for no PIN.", maxLength: 12 },
      ...(t.has_pin ? [{ name: "clearPin", label: "Current PIN", type: "select" as const, defaultValue: "keep", options: [{ value: "keep", label: "Keep it" }, { value: "remove", label: "Remove it" }] }] : []),
      { name: "active", label: "Accepting orders", type: "select" as const, defaultValue: t.is_active ? "yes" : "no", options: [{ value: "yes", label: "Yes, active" }, { value: "no", label: "No, disabled" }] }] });
    if (!v) return;
    const body: Record<string, unknown> = { number: v.number.trim(), label: v.label || null, area: v.area || null, capacity: v.capacity ? Number(v.capacity) : null, is_active: v.active === "yes" };
    if (v.clearPin === "remove") body.pin = ""; else if (v.pin?.trim()) body.pin = v.pin.trim();
    await act.run(() => api(`/admin/tables/${t.id}`, { method: "PATCH", body: JSON.stringify(body) }), "Table updated.");
  };
  const archive = async (t: TableRow) => {
    const ok = await dialogs.confirm({ title: `Archive table ${t.number}?`, message: "The table and its QR code stop working. Close any open session first.", confirmLabel: "Archive table", danger: true });
    if (ok) await act.run(() => api(`/admin/tables/${t.id}`, { method: "PATCH", body: JSON.stringify({ is_archived: true }) }), "Table archived.");
  };
  const generate = async (t: TableRow) => {
    if (t.has_active_qr) {
      const ok = await dialogs.confirm({ title: `Make a new QR for table ${t.number}?`, message: "The sticker already on the table stops working as soon as the new one is created. Guests with an open session can still finish their order.", confirmLabel: "Create new QR", danger: true });
      if (!ok) return;
    }
    await act.run(async () => { setIssued(await api<QrIssue>(`/admin/tables/${t.id}/qr`, { method: "POST" })); }, "QR code created. Download or print it now: it is shown only once.");
  };
  const revoke = async (t: TableRow) => {
    const v = await dialogs.form({ title: `Revoke QR for table ${t.number}`, submitLabel: "Revoke QR", danger: true, description: "Guests will no longer be able to open a session from the current sticker.", fields: [{ name: "reason", label: "Reason", required: true, maxLength: 200, defaultValue: "Sticker removed" }] });
    if (v) await act.run(() => api(`/admin/tables/${t.id}/qr/revoke`, { method: "POST", body: JSON.stringify({ reason: v.reason }) }), "QR code revoked.");
  };
  const bulk = async () => {
    const ok = await dialogs.confirm({ title: "Create QR codes for all active tables?", message: "Every active table gets a NEW QR code and its old sticker stops working. You can print the new stickers right away.", confirmLabel: "Create and print", danger: true });
    if (!ok) return;
    await act.run(async () => {
      const res = await api<{ count: number; items: QrIssue[] }>("/admin/tables/qr/bulk", { method: "POST", body: JSON.stringify({ confirm_rotate: true }) });
      if (!res.items.length) throw new Error("There are no active tables to print.");
      setPrintItems(res.items.map(stickerOf));
    }, "New QR codes created. The print dialog opens now.");
  };
  const closeSession = async (s: TableSessionRow) => {
    const v = await dialogs.form({ title: `Close session for table ${s.table.number}`, submitLabel: "Close session", danger: true, description: "Guests can no longer add orders. Existing orders are not affected.", fields: [{ name: "reason", label: "Reason (optional)", maxLength: 200 }] });
    if (v) await act.run(() => api(`/admin/table-sessions/${s.id}/close`, { method: "POST", body: JSON.stringify({ reason: v.reason || null }) }), "Session closed.");
  };
  const transfer = async (s: TableSessionRow) => {
    const targets = rows.filter((t) => t.id !== s.table.id && t.is_active && !t.open_session_id);
    if (!targets.length) { act.setError("There is no free table to move this party to."); return; }
    const v = await dialogs.form({ title: `Move table ${s.table.number} to…`, submitLabel: "Move party", fields: [{ name: "to", label: "New table", type: "select", required: true, options: targets.map((t) => ({ value: t.id, label: `Table ${t.number}${t.label ? ` · ${t.label}` : ""}` })) }] });
    if (v) await act.run(() => api(`/admin/table-sessions/${s.id}/transfer`, { method: "POST", body: JSON.stringify({ new_table_id: v.to }) }), "Party moved to the new table.");
  };

  const columns: Array<Column<TableRow>> = [
    { header: "Table", cell: (t) => <><b>Table {t.number}</b>{t.label ? ` · ${t.label}` : ""}<br /><small className="muted">{t.area || "No area"}{t.capacity ? ` · ${t.capacity} seats` : ""}</small></> },
    { header: "PIN", cell: (t) => (t.has_pin ? "Required" : "—") },
    { header: "Status", cell: (t) => <StatusPill value={t.is_active ? "active" : "inactive"} /> },
    { header: "QR code", cell: (t) => <StatusPill value={t.has_active_qr ? "active" : "unavailable"} /> },
    { header: "Guests", cell: (t) => (t.open_session_id ? <StatusPill value="pending" /> : "—") },
    { header: "Actions", cell: (t) => (
      <div className="action-row">
        <button className="small-button primary" disabled={act.busy || !t.is_active} onClick={() => void generate(t)}>{t.has_active_qr ? "New QR" : "Generate QR"}</button>
        {t.has_active_qr && <button className="small-button" disabled={act.busy} onClick={() => void revoke(t)}>Revoke QR</button>}
        <button className="small-button" disabled={act.busy} onClick={() => void edit(t)}>Edit</button>
        <button className="small-button danger" disabled={act.busy} onClick={() => void archive(t)}>Archive</button>
      </div>) },
  ];
  const sessionColumns: Array<Column<TableSessionRow>> = [
    { header: "Table", cell: (s) => <b>Table {s.table.number}{s.table.label ? ` · ${s.table.label}` : ""}</b> },
    { header: "Opened", cell: (s) => formatDate(s.opened_at) },
    { header: "Orders", cell: (s) => s.order_count },
    { header: "Actions", cell: (s) => (
      <div className="action-row">
        <button className="small-button" onClick={() => setViewSession(s)}>View orders</button>
        <button className="small-button" disabled={act.busy} onClick={() => void transfer(s)}>Move</button>
        <button className="small-button danger" disabled={act.busy} onClick={() => void closeSession(s)}>Close</button>
      </div>) },
  ];

  return (
    <div className="portal-list">
      <Feedback loading={tables.loading || sessions.loading} busy={act.busy} error={tables.error || sessions.error || act.error} success={act.success} />
      <Panel title="Dine-in tables" count={rows.length} actions={<span className="action-row"><Link className="small-button" href="/kiosk" target="_blank" rel="noopener">Open kiosk screen</Link><button className="small-button" disabled={act.busy || !rows.length} onClick={() => void bulk()}>Create &amp; print all QR codes</button><button className="small-button primary" onClick={() => void create()}>+ Add table</button></span>}>
        {rows.length ? <DataTable caption="Dine-in tables" columns={columns} rows={rows} rowKey={(t) => t.id} /> : !tables.loading && <EmptyState title="No tables yet">Add your tables, then generate a QR sticker for each one. Guests scan it to order from their seat.</EmptyState>}
        <p className="muted small-note">A QR code is shown only once, when it is created (the server keeps just a fingerprint). If you lose a sticker, create a new QR for that table.</p>
      </Panel>
      <Panel title="Open table sessions" count={open.length}>
        {open.length ? <DataTable caption="Open table sessions" columns={sessionColumns} rows={open} rowKey={(s) => s.id} /> : <p className="muted">No guests are connected to a table right now.</p>}
      </Panel>
      {issued && <QrModal issued={issued} onClose={() => setIssued(null)} onPrint={() => { setPrintItems([stickerOf(issued)]); }} />}
      {viewSession && <SessionOrdersModal session={viewSession} onClose={() => setViewSession(null)} />}
      {printItems && <QrPrintSheet items={printItems} onDone={() => setPrintItems(null)} />}
    </div>
  );
}

function QrModal({ issued, onClose, onPrint }: { issued: QrIssue; onClose: () => void; onPrint: () => void }) {
  const title = stickerOf(issued).title;
  const download = async () => {
    const url = await qrPngDataUrl(issued.url);
    const a = document.createElement("a"); a.href = url; a.download = `table-${issued.table_number}-qr.png`; a.click();
  };
  return (
    <Modal title={`QR code · ${title}`} onClose={onClose}>
      <div style={{ textAlign: "center" }}>
        <QrImage value={issued.url} size={260} alt={`QR code for ${title}`} />
        <p className="muted" style={{ wordBreak: "break-all", fontSize: 12, marginTop: 10 }}>{issued.url}</p>
        <div className="notice" role="note">This is the only time this QR code is shown. Download or print it before closing.</div>
        <div className="dialog-actions">
          <button className="outline-button" onClick={() => void download()}>Download PNG</button>
          <button className="gold-button" onClick={onPrint}>Print sticker</button>
        </div>
      </div>
    </Modal>
  );
}

function SessionOrdersModal({ session, onClose }: { session: TableSessionRow; onClose: () => void }) {
  const orders = useApi<AdminOrder[]>(`/admin/table-sessions/${session.id}/orders`);
  const rows = orders.data ?? [];
  return (
    <Modal title={`Table ${session.table.number} · orders`} onClose={onClose}>
      <Feedback loading={orders.loading} error={orders.error} />
      {rows.length ? <DataTable caption="Orders in this session" rows={rows} rowKey={(o) => o.id} columns={[
        { header: "Order", cell: (o) => o.order_number }, { header: "Guest", cell: (o) => o.customer_name || "Guest" },
        { header: "Status", cell: (o) => <StatusPill value={o.status} /> }, { header: "Payment", cell: (o) => humanize(o.payment_status) }, { header: "Total", cell: (o) => money(o.total_paise) },
      ]} /> : !orders.loading && <p className="muted">No orders in this session yet. Each guest&apos;s order is billed separately.</p>}
    </Modal>
  );
}
