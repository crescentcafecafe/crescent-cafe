"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { bpsToPercent, formatDate, humanize, money, paiseToRupees, percentToBps, rupeesToPaise } from "@/lib/format";
import { conditionsLine, discountLabel, emptyDraft, offerPreview, validateOffer } from "@/lib/offers";
import type { OfferDraft, OfferErrors } from "@/lib/offers";
import { useApi } from "@/lib/use-api";
import { useDialogs } from "@/lib/dialogs";
import { useAction } from "@/lib/use-action";
import { usePage } from "@/features/portal/usePage";
import { DataTable, Feedback, StatusPill } from "@/components/ui/ui";
import { RowSkeleton, useDelayedFlag } from "@/components/ui/Skeleton";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorSummary, focusField, TextAreaField, TextField } from "@/components/ui/Field";
import { Switch } from "@/features/admin/AdminMenu";
import type { OfferRow, RedemptionRow } from "@/lib/models";

export function AdminOffers() {
  const page = usePage<OfferRow[]>("/admin/offers");
  const { act } = page;
  const rows = page.data ?? [];
  const [form, setForm] = useState<OfferRow | "new" | null>(null);
  const [manageId, setManageId] = useState<string | null>(null);
  const showSkeleton = useDelayedFlag(page.status.loading && !page.data);
  const isActive = (o: OfferRow) => (o.status || "active") === "active";

  return (
    <div className="portal-list">
      <Feedback {...page.status} loading={false} />
      <div className="admin-toolbar"><h2 style={{ margin: 0, fontSize: 18 }}>Offers <small className="muted">({rows.length})</small></h2><button type="button" className="gold-button" onClick={() => setForm("new")}>+ New offer</button></div>
      {page.status.loading && !page.data ? (showSkeleton ? <RowSkeleton rows={3} /> : <div style={{ minHeight: 200 }} />)
        : rows.length === 0 ? <div className="empty-state"><strong>No offers yet</strong>Create an offer to show it on the customer home page and at checkout.<div style={{ marginTop: 12 }}><button type="button" className="gold-button" onClick={() => setForm("new")}>Create your first offer</button></div></div>
        : <ul className="offer-list" aria-label="Offers">{rows.map((o) => {
          const codes = (o.coupons ?? []).filter((c) => c.is_active !== false).map((c) => c.code);
          return <li key={o.id} className={`offer-card${isActive(o) ? "" : " paused"}`}>
            <div className="offer-head"><span className="offer-discount">{discountLabel(o)}</span><label className="item-switch"><span>{isActive(o) ? "Active" : humanize(o.status) || "Paused"}</span><Switch checked={isActive(o)} disabled={act.busy} label={`${o.name} active`} onChange={(next) => void act.run(() => api(`/admin/offers/${o.id}`, { method: "PATCH", body: JSON.stringify({ status: next ? "active" : "paused" }) }), next ? "Offer is active." : "Offer paused.")} /></label></div>
            <h3>{o.name}</h3>
            <p className="muted">{conditionsLine(o)}</p>
            <div className="code-chips">{codes.length ? codes.map((c) => <span key={c} className="code-chip">{c}</span>) : <span className="field-hint">Applied automatically</span>}</div>
            <div className="offer-foot"><small className="muted">Used {o.redemptions_consumed ?? 0} {(o.redemptions_consumed ?? 0) === 1 ? "time" : "times"}</small><span className="action-row"><button type="button" className="small-button" onClick={() => setManageId(o.id)}>Codes and usage</button><button type="button" className="small-button" onClick={() => setForm(o)}>Edit</button></span></div>
          </li>;
        })}</ul>}
      {form && <OfferForm key={form === "new" ? "new" : form.id} offer={form === "new" ? null : form} busy={act.busy} onClose={() => setForm(null)} run={act.run} />}
      {manageId && rows.find((o) => o.id === manageId) && <CouponManager offer={rows.find((o) => o.id === manageId)!} onClose={() => setManageId(null)} onChanged={page.reload} />}
    </div>
  );
}

function draftFrom(o: OfferRow | null): OfferDraft {
  if (!o) return emptyDraft();
  return { name: o.name, type: o.discount_type, value: o.discount_type === "percent" ? bpsToPercent(o.value) : paiseToRupees(o.value), min: o.min_order_paise ? paiseToRupees(o.min_order_paise) : "", code: "", cap: o.max_discount_paise ? paiseToRupees(o.max_discount_paise) : "", total: o.total_redemption_limit ? String(o.total_redemption_limit) : "", per: o.per_customer_limit ? String(o.per_customer_limit) : "", description: o.description ?? "" };
}

/** Create or edit an offer. Only the field that matches the chosen discount type is shown. */
function OfferForm({ offer, busy, onClose, run }: { offer: OfferRow | null; busy: boolean; onClose: () => void; run: (fn: () => Promise<unknown>, message?: string) => Promise<boolean> }) {
  const isNew = offer === null;
  const [d, setD] = useState<OfferDraft>(() => draftFrom(offer));
  const [errors, setErrors] = useState<OfferErrors>({});
  const set = <K extends keyof OfferDraft>(key: K, value: OfferDraft[K]) => { setD((p) => ({ ...p, [key]: value })); setErrors((p) => ({ ...p, [key]: undefined })); };

  const save = async () => {
    const found = validateOffer(d, { isNew }); setErrors(found);
    const first = (["name", "value", "min", "code", "cap", "total", "per"] as const).find((k) => found[k]);
    if (first) { focusField(`of-${first}`); return; }
    const value = d.type === "percent" ? percentToBps(d.value) : rupeesToPaise(d.value);
    const common = { name: d.name.trim(), description: d.description.trim() || (isNew ? undefined : null), min_order_paise: rupeesToPaise(d.min) ?? 0, max_discount_paise: d.type === "percent" ? rupeesToPaise(d.cap) : null, total_redemption_limit: d.total.trim() ? Number(d.total) : null, per_customer_limit: d.per.trim() ? Number(d.per) : null };
    const ok = isNew
      ? await run(() => api("/admin/offers", { method: "POST", body: JSON.stringify({ ...common, discount_type: d.type, value, is_listed: true, max_discount_paise: common.max_discount_paise ?? undefined, total_redemption_limit: common.total_redemption_limit ?? undefined, per_customer_limit: common.per_customer_limit ?? undefined, coupon_code: d.code.trim() ? d.code.trim().toUpperCase() : undefined }) }), "Offer created.")
      : await run(() => api(`/admin/offers/${offer.id}`, { method: "PATCH", body: JSON.stringify({ ...common, value }) }), "Offer saved.");
    if (ok) onClose();
  };

  return (
    <Sheet open title={isNew ? "New offer" : `Edit ${offer.name}`} onClose={onClose} wide footer={<><button type="button" className="outline-button" onClick={onClose}>Cancel</button><button type="button" className="gold-button" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : isNew ? "Create offer" : "Save changes"}</button></>}>
      <ErrorSummary items={(["name", "value", "min", "code", "cap", "total", "per"] as const).map((k) => ({ id: `of-${k}`, message: errors[k] }))} />
      <TextField id="of-name" label="Offer name" value={d.name} maxLength={100} onChange={(e) => set("name", e.target.value)} error={errors.name} />
      {isNew && <div className="field"><span className="label-like" id="of-type-label">Discount type</span>
        <div className="segmented" role="radiogroup" aria-labelledby="of-type-label"><button type="button" role="radio" aria-checked={d.type === "percent"} className={d.type === "percent" ? "active" : ""} onClick={() => set("type", "percent")}>Percent off</button><button type="button" role="radio" aria-checked={d.type === "fixed"} className={d.type === "fixed" ? "active" : ""} onClick={() => set("type", "fixed")}>Rupees off</button></div></div>}
      {d.type === "percent"
        ? <TextField id="of-value" label="Percent off" inputMode="decimal" placeholder="20" value={d.value} onChange={(e) => set("value", e.target.value)} error={errors.value} hint="For example 20 means 20% off." />
        : <TextField id="of-value" label="Rupees off" inputMode="decimal" placeholder="50" value={d.value} onChange={(e) => set("value", e.target.value)} error={errors.value} hint="A fixed amount taken off the order." />}
      <TextField id="of-min" label="Minimum order (₹)" optional inputMode="decimal" placeholder="299" value={d.min} onChange={(e) => set("min", e.target.value)} error={errors.min} />
      {isNew && <TextField id="of-code" label="Coupon code" optional value={d.code} maxLength={40} autoCapitalize="characters" placeholder="CRES20" onChange={(e) => set("code", e.target.value.toUpperCase())} error={errors.code} hint="Leave empty to apply the offer automatically." />}
      <details className="more"><summary>More limits</summary>
        <div className="form-grid">
          {d.type === "percent" && <TextField id="of-cap" label="Most discount per order (₹)" optional inputMode="decimal" value={d.cap} onChange={(e) => set("cap", e.target.value)} error={errors.cap} />}
          <TextField id="of-total" label="Total uses allowed" optional inputMode="numeric" value={d.total} onChange={(e) => set("total", e.target.value)} error={errors.total} />
          <TextField id="of-per" label="Uses per customer" optional inputMode="numeric" value={d.per} onChange={(e) => set("per", e.target.value)} error={errors.per} />
          <div className="full"><TextAreaField id="of-description" label="Description" optional value={d.description} maxLength={300} onChange={(e) => set("description", e.target.value)} /></div>
        </div>
      </details>
      <p className="preview-line" aria-live="polite">{offerPreview(d)}</p>
    </Sheet>
  );
}

function CouponManager({ offer, onClose, onChanged }: { offer: OfferRow; onClose: () => void; onChanged: () => void }) {
  const dialogs = useDialogs();
  const uses = useApi<RedemptionRow[]>(`/admin/offers/${offer.id}/redemptions?limit=100`);
  const act = useAction(() => { onChanged(); uses.reload(); });
  const add = async () => {
    const v = await dialogs.form({ title: `New code for ${offer.name}`, submitLabel: "Add code", fields: [{ name: "code", label: "Coupon code", required: true, maxLength: 40, help: "Letters and numbers. Codes are not case sensitive and must be unique." }] });
    if (v) await act.run(() => api(`/admin/offers/${offer.id}/coupons`, { method: "POST", body: JSON.stringify({ code: v.code.trim().toUpperCase() }) }), "Code added.");
  };
  const toggle = (id: string, active: boolean) => act.run(() => api(`/admin/coupons/${id}/active`, { method: "PATCH", body: JSON.stringify({ is_available: !active }) }), active ? "Code turned off." : "Code turned on.");
  const coupons = offer.coupons ?? [];
  return (
    <Sheet open title={`${offer.name}`} onClose={onClose} wide>
      <Feedback busy={act.busy} error={act.error || uses.error} success={act.success} loading={false} />
      <section className="editor-block" aria-label="Codes">
        <div className="row-between"><h3>Codes</h3><button type="button" className="small-button primary" disabled={act.busy} onClick={() => void add()}>+ Add code</button></div>
        {coupons.length ? coupons.map((c) => (
          <div className="option-row" key={c.id ?? c.code}><span><b>{c.code}</b>{c.is_active === false ? " · off" : ""}</span>{c.id && <button type="button" className="small-button" disabled={act.busy} onClick={() => void toggle(c.id!, c.is_active !== false)}>{c.is_active === false ? "Turn on" : "Turn off"}</button>}</div>)) : <p className="field-hint">No codes. This offer applies automatically.</p>}
      </section>
      <section className="editor-block" aria-label="Usage">
        <h3>Usage ({offer.redemptions_consumed ?? 0} used)</h3>
        {(uses.data ?? []).length ? <DataTable caption="Offer usage" rows={uses.data ?? []} rowKey={(r) => r.id} columns={[
          { header: "When", cell: (r) => formatDate(r.consumed_at || r.created_at) }, { header: "Status", cell: (r) => <StatusPill value={r.status} /> },
          { header: "Discount", cell: (r) => money(r.discount_paise) }, { header: "Who", cell: (r) => (r.customer_id ? "Signed-in customer" : "Guest") },
        ]} /> : !uses.loading && <p className="field-hint">Nobody has used this offer yet.</p>}
      </section>
    </Sheet>
  );
}
