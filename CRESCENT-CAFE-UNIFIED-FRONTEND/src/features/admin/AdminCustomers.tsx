"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { formatDate, money } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { useDialogs } from "@/lib/dialogs";
import { Modal } from "@/components/ui/Modal";
import { DataTable, EmptyState, Feedback, KeyValueRows, Panel, StatusPill, type Column } from "@/components/ui/ui";
import type { CustomerDetail, CustomerRow, Paginated } from "@/lib/models";

const PAGE_SIZE = 25;

export function AdminCustomers() {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  useEffect(() => { const t = setTimeout(() => { setSearch(query.trim()); setOffset(0); }, 350); return () => clearTimeout(t); }, [query]);

  const path = `/admin/customers?limit=${PAGE_SIZE}&offset=${offset}${search ? `&q=${encodeURIComponent(search)}` : ""}`;
  const list = useApi<Paginated<CustomerRow>>(path, { live: true });
  const rows = list.data?.items ?? []; const total = list.data?.total ?? rows.length;

  const columns: Array<Column<CustomerRow>> = [
    { header: "Customer", cell: (c) => <button className="text-link" onClick={() => setOpenId(c.id)}><b>{c.name}</b></button> },
    { header: "Contact", cell: (c) => <>{c.phone || "No phone"}<br /><small className="muted">{c.email || "No e-mail"}</small></> },
    { header: "Orders", cell: (c) => c.orders_count },
    { header: "Spent", cell: (c) => money(c.total_spent_paise) },
    { header: "Last order", cell: (c) => formatDate(c.last_order_at) },
    { header: "Status", cell: (c) => <StatusPill value={c.is_active ? "active" : "inactive"} /> },
  ];
  const from = total === 0 ? 0 : offset + 1; const to = Math.min(offset + PAGE_SIZE, total);
  return (
    <>
      <Panel title="Customer directory" count={total} actions={<input className="input" type="search" aria-label="Search customers" placeholder="Search name, e-mail or phone" value={query} onChange={(e) => setQuery(e.target.value)} />}>
        <Feedback loading={list.loading} error={list.error} />
        {rows.length ? <DataTable caption="Customers" columns={columns} rows={rows} rowKey={(c) => c.id} /> : !list.loading && <EmptyState title={search ? "No customers match your search" : "No customers yet"}>Customers appear here after they register or sign in with Google.</EmptyState>}
        {total > PAGE_SIZE && <div className="action-row" style={{ justifyContent: "space-between", marginTop: 12 }}>
          <span className="muted" style={{ fontSize: 13 }}>{from}–{to} of {total}</span>
          <span className="action-row"><button className="small-button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}>Previous</button><button className="small-button" disabled={offset + PAGE_SIZE >= total} onClick={() => setOffset(offset + PAGE_SIZE)}>Next</button></span>
        </div>}
      </Panel>
      {openId && <CustomerDialog id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} />}
    </>
  );
}

function CustomerDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const detail = useApi<CustomerDetail>(`/admin/customers/${id}`);
  const act = useAction(() => { detail.reload(); onChanged(); });
  const dialogs = useDialogs();
  const c = detail.data;
  const toggle = async () => {
    if (!c) return;
    const ok = await dialogs.confirm({ title: `${c.is_active ? "Deactivate" : "Reactivate"} ${c.name}?`, message: c.is_active ? "They will not be able to sign in or place orders until reactivated." : "They will be able to sign in and order again.", confirmLabel: c.is_active ? "Deactivate" : "Reactivate", danger: c.is_active });
    if (ok) await act.run(() => api(`/admin/customers/${c.id}/active`, { method: "PATCH", body: JSON.stringify({ is_active: !c.is_active }) }), "Customer updated.");
  };
  return (
    <Modal title={c?.name ?? "Customer"} onClose={onClose}>
      <Feedback loading={detail.loading} busy={act.busy} error={detail.error || act.error} success={act.success} />
      {c && <>
        <KeyValueRows rows={[["E-mail", c.email || "—"], ["Phone", c.phone || "—"], ["Joined", formatDate(c.created_at)], ["Sign-in", c.google_linked ? "Google" : "E-mail & password"], ["Marketing", c.marketing_opt_in ? "Opted in" : "Not opted in"], ["Orders / spent", `${c.orders_count} · ${money(c.total_spent_paise)}`]]} />
        <div className="action-row" style={{ margin: "12px 0" }}><button className={`small-button ${c.is_active ? "danger" : "primary"}`} disabled={act.busy} onClick={() => void toggle()}>{c.is_active ? "Deactivate account" : "Reactivate account"}</button></div>
        <h3 style={{ margin: "8px 0" }}>Recent orders</h3>
        {c.orders.length ? <DataTable caption="Recent orders" rowKey={(o) => o.id} rows={c.orders} columns={[
          { header: "Order", cell: (o) => o.order_number }, { header: "Type", cell: (o) => o.order_type.replaceAll("_", " ") },
          { header: "Status", cell: (o) => <StatusPill value={o.status} /> }, { header: "Total", cell: (o) => money(o.total_paise) }, { header: "Placed", cell: (o) => formatDate(o.created_at) },
        ]} /> : <p className="muted">No orders yet.</p>}
      </>}
    </Modal>
  );
}
