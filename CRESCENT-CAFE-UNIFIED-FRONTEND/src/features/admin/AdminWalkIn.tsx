"use client";
import { useMemo, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { money } from "@/lib/format";
import { isValidPhone } from "@/lib/validate";
import { useApi } from "@/lib/use-api";
import { Modal } from "@/components/ui/Modal";
import { Feedback } from "@/components/ui/ui";
import type { AdminMenu, TableRow } from "@/lib/models";
import type { MenuItem } from "@/lib/types";

type Line = { key: string; item: MenuItem; quantity: number; variantId?: string; addonIds: string[] };

const lineKey = (itemId: string, variantId?: string, addonIds: string[] = []) => `${itemId}|${variantId ?? ""}|${[...addonIds].sort().join(",")}`;
const unitPrice = (l: Line) => (l.item.variants?.find((v) => v.id === l.variantId)?.price_paise ?? l.item.price_paise) + (l.item.addons ?? []).filter((a) => l.addonIds.includes(a.id)).reduce((s, a) => s + a.price_paise, 0);

/** Counter / walk-in order entered by staff. The server prices it with the same tax and discount rules as app orders. */
export function AdminWalkIn({ onClose, onCreated }: { onClose: () => void; onCreated: (orderNumber: string) => void }) {
  const menu = useApi<AdminMenu>("/admin/menu");
  const tables = useApi<TableRow[]>("/admin/tables");
  const [lines, setLines] = useState<Line[]>([]);
  const [search, setSearch] = useState("");
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [table, setTable] = useState("");
  const [notes, setNotes] = useState(""); const [coupon, setCoupon] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [idem] = useState(() => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now())));

  const categories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (menu.data?.categories ?? []).map((c) => ({ ...c, items: c.items.filter((i) => i.is_available && !i.is_archived && (!q || i.name.toLowerCase().includes(q))) })).filter((c) => c.items.length);
  }, [menu.data, search]);
  const total = lines.reduce((s, l) => s + unitPrice(l) * l.quantity, 0);

  const add = (item: MenuItem, variantId?: string, addonIds: string[] = []) => setLines((prev) => {
    const key = lineKey(item.id, variantId, addonIds); const found = prev.find((l) => l.key === key);
    return found ? prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, l.quantity + 1) } : l)) : [...prev, { key, item, variantId, addonIds, quantity: 1 }];
  });
  const setQty = (key: string, q: number) => setLines((prev) => (q <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, q) } : l))));

  const submit = async () => {
    setError("");
    if (!lines.length) { setError("Add at least one item."); return; }
    if (phone.trim() && !isValidPhone(phone)) { setError("That mobile number does not look right."); return; }
    setBusy(true);
    try {
      const res = await api<{ order: { order_number: string } }>("/admin/orders", {
        method: "POST", headers: { "Idempotency-Key": idem },
        body: JSON.stringify({
          order_type: "walk_in", payment_method: "cash", source: "customer_app",
          items: lines.map((l) => ({ menu_item_id: l.item.id, quantity: l.quantity, ...(l.variantId ? { variant_id: l.variantId } : {}), addons: l.addonIds.map((id) => ({ addon_id: id, quantity: 1 })) })),
          customer_name: name.trim() || undefined, customer_phone: phone.trim() || undefined, table_id: table || undefined,
          special_instructions: notes.trim() || undefined, coupon_code: coupon.trim() || undefined,
        }),
      });
      onCreated(res.order.order_number);
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };

  return (
    <Modal title="New walk-in order" onClose={onClose}>
      <Feedback loading={menu.loading && !menu.data} error={menu.error} />
      <input className="input" type="search" placeholder="Search the menu" aria-label="Search the menu" value={search} onChange={(e) => setSearch(e.target.value)} data-autofocus />
      <div className="walkin-menu">
        {categories.map((c) => <section key={c.id}><h4>{c.name}</h4>{c.items.map((i) => <WalkInItem key={i.id} item={i} onAdd={add} />)}</section>)}
        {!menu.loading && !categories.length && <p className="muted">No available items match.</p>}
      </div>
      <h4 style={{ margin: "14px 0 6px" }}>Order ({lines.reduce((s, l) => s + l.quantity, 0)} items)</h4>
      {lines.length ? <ul className="walkin-lines">{lines.map((l) => (
        <li key={l.key}>
          <span><b>{l.item.name}</b>{l.variantId ? ` · ${l.item.variants?.find((v) => v.id === l.variantId)?.name}` : ""}{l.addonIds.length ? <small className="muted block">+ {(l.item.addons ?? []).filter((a) => l.addonIds.includes(a.id)).map((a) => a.name).join(", ")}</small> : null}</span>
          <span className="action-row"><button className="small-button" aria-label={`Fewer ${l.item.name}`} onClick={() => setQty(l.key, l.quantity - 1)}>−</button><b>{l.quantity}</b><button className="small-button" aria-label={`More ${l.item.name}`} onClick={() => setQty(l.key, l.quantity + 1)}>+</button><span style={{ minWidth: 70, textAlign: "right" }}>{money(unitPrice(l) * l.quantity)}</span></span>
        </li>))}</ul> : <p className="muted">Nothing added yet.</p>}
      <div className="form-grid">
        <div className="field"><label htmlFor="wi-name">Customer name (optional)</label><input id="wi-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="wi-phone">Mobile (optional)</label><input id="wi-phone" value={phone} inputMode="tel" onChange={(e) => setPhone(e.target.value)} /></div>
        <div className="field"><label htmlFor="wi-table">Table (optional)</label><select id="wi-table" value={table} onChange={(e) => setTable(e.target.value)}><option value="">No table / takeaway</option>{(tables.data ?? []).filter((t) => t.is_active).map((t) => <option key={t.id} value={t.id}>Table {t.number}{t.label ? ` · ${t.label}` : ""}</option>)}</select></div>
        <div className="field"><label htmlFor="wi-coupon">Coupon (optional)</label><input id="wi-coupon" value={coupon} maxLength={40} onChange={(e) => setCoupon(e.target.value)} /></div>
      </div>
      <div className="field"><label htmlFor="wi-notes">Kitchen notes (optional)</label><input id="wi-notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} /></div>
      {error && <div className="error-box" role="alert">{error}</div>}
      <p className="muted small-note">Paid at the counter in cash. Estimated {money(total)} before tax and discounts; the server calculates the final bill. Confirm the cash under Payments → counter payments.</p>
      <div className="dialog-actions"><button className="outline-button" onClick={onClose}>Cancel</button><button className="gold-button" disabled={busy || !lines.length} onClick={() => void submit()}>{busy ? "Creating…" : "Create order"}</button></div>
    </Modal>
  );
}

function WalkInItem({ item, onAdd }: { item: MenuItem; onAdd: (item: MenuItem, variantId?: string, addonIds?: string[]) => void }) {
  const variants = (item.variants ?? []).filter((v) => v.is_available && !v.is_archived);
  const addons = (item.addons ?? []).filter((a) => a.is_available && !a.is_archived);
  const [variantId, setVariantId] = useState(variants[0]?.id ?? "");
  const [picked, setPicked] = useState<string[]>([]);
  const price = (variants.find((v) => v.id === variantId)?.price_paise ?? item.price_paise) + addons.filter((a) => picked.includes(a.id)).reduce((s, a) => s + a.price_paise, 0);
  return (
    <div className="walkin-item">
      <div><b>{item.name}</b> <small className="muted">{money(price)}</small>
        {addons.length > 0 && <details><summary className="muted small-note">Extras</summary>{addons.map((a) => <label key={a.id} className="check-row"><input type="checkbox" checked={picked.includes(a.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))} /> {a.name} (+{money(a.price_paise)})</label>)}</details>}
      </div>
      <span className="action-row">
        {variants.length > 0 && <select aria-label={`Size for ${item.name}`} className="input" value={variantId} onChange={(e) => setVariantId(e.target.value)}>{variants.map((v) => <option key={v.id} value={v.id}>{v.name} · {money(v.price_paise)}</option>)}</select>}
        <button className="small-button primary" onClick={() => { onAdd(item, variantId || undefined, picked); setPicked([]); }}>Add</button>
      </span>
    </div>
  );
}
