"use client";
import { useMemo, useState } from "react";
import { SessionsPanel } from "@/components/SessionsPanel";
import { api } from "@/lib/api";
import { bpsToPercent, percentToBps } from "@/lib/format";
import { useDialogs } from "@/lib/dialogs";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { buildFields, buildPatch, countChanges } from "@/lib/settings-form";
import type { Draft, SettingField } from "@/lib/settings-form";
import { CAFE_META, DELIVERY_META, GROUPS } from "@/lib/settings-meta";
import type { SettingGroup } from "@/lib/settings-meta";
import { Feedback } from "@/components/ui/ui";
import { RowSkeleton, useDelayedFlag } from "@/components/ui/Skeleton";
import { focusField } from "@/components/ui/Field";
import { Switch } from "@/features/admin/AdminMenu";
import type { SettingsObject, TaxClass } from "@/lib/models";

type Src = "cafe" | "delivery";
type Field = SettingField & { src: Src };
const taxPercent = (t: TaxClass) => t.rate_percent ?? Number(bpsToPercent(t.rate_bps));
type Gateway = { enabled?: boolean; configured?: boolean; cash_on_delivery_enabled?: boolean };

export function AdminSettings() {
  const cafe = useApi<SettingsObject>("/admin/settings/cafe");
  const delivery = useApi<SettingsObject>("/admin/settings/delivery");
  const taxes = useApi<TaxClass[]>("/admin/settings/taxes");
  const gateways = useApi<Record<string, unknown>>("/admin/payment-gateways");
  const act = useAction(() => { cafe.reload(); delivery.reload(); taxes.reload(); gateways.reload(); });
  const dialogs = useDialogs();
  const [draft, setDraft] = useState<Draft>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<Set<SettingGroup>>(new Set(["ordering"]));
  const showSkeleton = useDelayedFlag(cafe.loading && !cafe.data);

  const fields = useMemo<Field[]>(() => [
    ...buildFields(cafe.data, CAFE_META).map((f) => ({ ...f, src: "cafe" as const })),
    ...buildFields(delivery.data, DELIVERY_META).map((f) => ({ ...f, src: "delivery" as const })),
  ], [cafe.data, delivery.data]);
  const id = (f: Field) => `${f.src}.${f.key}`;
  const valueOf = (f: Field) => draft[id(f)] ?? f.initial;
  const bySrc = (src: Src) => fields.filter((f) => f.src === src);
  const draftOf = (src: Src): Draft => Object.fromEntries(bySrc(src).map((f) => [f.key, valueOf(f)]));
  const changes = countChanges(bySrc("cafe"), draftOf("cafe")) + countChanges(bySrc("delivery"), draftOf("delivery"));
  const set = (f: Field, value: string | boolean) => { setDraft((d) => ({ ...d, [id(f)]: value })); setErrors((e) => ({ ...e, [id(f)]: "" })); };

  const discard = () => { setDraft({}); setErrors({}); };
  const save = async () => {
    const found: Record<string, string> = {}; const patches: Record<Src, Record<string, unknown>> = { cafe: {}, delivery: {} };
    for (const src of ["cafe", "delivery"] as const) {
      const r = buildPatch(bySrc(src), draftOf(src));
      patches[src] = r.patch; for (const [k, m] of Object.entries(r.errors)) found[`${src}.${k}`] = m;
    }
    setErrors(found);
    const firstKey = Object.keys(found)[0];
    if (firstKey) {
      const f = fields.find((x) => id(x) === firstKey);
      if (f?.group) setOpen((o) => new Set(o).add(f.group as SettingGroup));
      window.setTimeout(() => focusField(`setting-${firstKey}`), 80);
      return;
    }
    const ok = await act.run(async () => {
      if (Object.keys(patches.cafe).length) await api("/admin/settings/cafe", { method: "PATCH", body: JSON.stringify(patches.cafe) });
      if (Object.keys(patches.delivery).length) await api("/admin/settings/delivery", { method: "PATCH", body: JSON.stringify(patches.delivery) });
    }, "Settings saved.");
    if (ok) setDraft({});
  };

  const taxFields = (t?: TaxClass) => [
    ...(t ? [] : [{ name: "name", label: "Tax class name", required: true, maxLength: 60 }]),
    { name: "rate", label: "Rate (%)", type: "percent" as const, required: true, defaultValue: t ? String(taxPercent(t)) : "5", help: "For example 5 or 18." },
    { name: "default", label: "Default tax class", type: "select" as const, defaultValue: t?.is_default ? "yes" : "no", options: [{ value: "no", label: "No" }, { value: "yes", label: "Yes, use for new items" }] },
  ];
  const addTax = async () => {
    const v = await dialogs.form({ title: "Add tax class", submitLabel: "Add tax class", fields: taxFields() });
    if (v) await act.run(() => api("/admin/settings/taxes", { method: "POST", body: JSON.stringify({ name: v.name, rate_bps: percentToBps(v.rate), is_default: v.default === "yes", is_active: true }) }), "Tax class created.");
  };
  const editTax = async (t: TaxClass) => {
    const v = await dialogs.form({ title: `Edit ${t.name}`, fields: taxFields(t) });
    if (v) await act.run(() => api(`/admin/settings/taxes/${t.id}`, { method: "PATCH", body: JSON.stringify({ rate_bps: percentToBps(v.rate), is_default: v.default === "yes" }) }), "Tax class updated.");
  };
  const setGateway = (patch: Record<string, boolean>, message: string) => act.run(() => api("/admin/payment-gateways", { method: "PUT", body: JSON.stringify(patch) }), message);

  const renderField = (f: Field) => {
    const fid = `setting-${id(f)}`; const error = errors[id(f)]; const v = valueOf(f);
    if (f.kind === "boolean") return <div className="setting-row" key={id(f)}><label htmlFor={fid}><b>{f.label}</b>{f.help && <small className="field-hint">{f.help}</small>}</label><button id={fid} type="button" role="switch" aria-checked={Boolean(v)} className={`switch${v ? " on" : ""}`} onClick={() => set(f, !v)}><span /></button></div>;
    return <div className={`field${error ? " has-error" : ""}`} key={id(f)}>
      <label htmlFor={fid}>{f.label}</label>
      {f.kind === "json" ? <textarea id={fid} className="mono" rows={5} value={String(v)} onChange={(e) => set(f, e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${fid}-err` : undefined} />
        : <input id={fid} value={String(v)} inputMode={f.kind === "text" || f.kind === "list" ? undefined : "decimal"} onChange={(e) => set(f, e.target.value)} aria-invalid={error ? true : undefined} aria-describedby={error ? `${fid}-err` : undefined} />}
      {f.help && !error && <small className="field-hint">{f.help}</small>}
      {error && <small className="field-error" id={`${fid}-err`} role="alert">{error}</small>}
    </div>;
  };

  const groupFields = (g: SettingGroup) => fields.filter((f) => f.group === g);
  const toggleGroup = (g: SettingGroup, isOpen: boolean) => setOpen((o) => { const n = new Set(o); if (isOpen) n.add(g); else n.delete(g); return n; });
  const gw = gateways.data ?? {};
  const gwRow = (key: "razorpay" | "cashfree", name: string) => {
    const g = (gw[key] ?? {}) as Gateway; const ready = Boolean(g.configured);
    return <div className="setting-row" key={key}><div><b>{name}</b><span className={`status-pill ${ready ? (g.enabled ? "success" : "") : "danger"}`}>{!ready ? "Not set up" : g.enabled ? "On" : "Off"}</span><small className="field-hint">{ready ? "Customers can pay online with UPI and cards." : "Add the keys on your hosting dashboard, then come back to turn this on."}</small></div><Switch checked={Boolean(g.enabled)} disabled={!ready || act.busy} label={`${name} online payments`} onChange={(next) => void setGateway({ [`${key}_enabled`]: next }, `${name} turned ${next ? "on" : "off"}.`)} /></div>;
  };
  const cash = (gw.cash ?? {}) as Gateway;

  if (cafe.loading && !cafe.data) return <div className="portal-list">{showSkeleton ? <RowSkeleton rows={4} /> : <div style={{ minHeight: 300 }} />}</div>;
  return (
    <div className="portal-list settings-page">
      <Feedback busy={act.busy} error={cafe.error || delivery.error || taxes.error || gateways.error || act.error} success={act.success} loading={false} />
      {GROUPS.map((g) => {
        const list = groupFields(g.id);
        const extra = g.id === "invoice" || g.id === "advanced";
        if (!list.length && !extra) return null;
        return <details key={g.id} className="settings-group" open={open.has(g.id)} onToggle={(e) => toggleGroup(g.id, (e.currentTarget as HTMLDetailsElement).open)}>
          <summary><span><b>{g.title}</b><small>{g.blurb}</small></span></summary>
          <div className="settings-body">
            {list.map(renderField)}
            {g.id === "invoice" && <div className="editor-block" aria-label="Tax classes">
              <div className="row-between"><h3>Tax classes</h3><button type="button" className="small-button primary" onClick={() => void addTax()}>+ Add tax class</button></div>
              {(taxes.data ?? []).length ? (taxes.data ?? []).map((t) => <div className="option-row" key={t.id}><span><b>{t.name}</b><small className="muted" style={{ display: "block" }}>{taxPercent(t).toFixed(2)}%{t.is_default ? " · default" : ""}{t.is_active ? "" : " · inactive"}</small></span><button type="button" className="small-button" onClick={() => void editTax(t)}>Edit</button></div>) : <p className="field-hint">No tax classes yet.</p>}
              <p className="field-hint">Your tax is 0% until you add your GST rate. Ask your accountant which rate applies.</p>
            </div>}
          </div>
        </details>;
      })}
      <details className="settings-group" open={open.has("ordering") && false}>
        <summary><span><b>Payments</b><small>Which ways customers can pay.</small></span></summary>
        <div className="settings-body">
          {gwRow("razorpay", "Razorpay")}{gwRow("cashfree", "Cashfree")}
          <div className="setting-row"><div><b>Cash at the cafe</b><small className="field-hint">Customers pay at the counter.</small></div><Switch checked={Boolean(cash.enabled)} disabled={act.busy} label="Cash at the cafe" onChange={(next) => void setGateway({ cash_enabled: next }, `Cash turned ${next ? "on" : "off"}.`)} /></div>
          <div className="setting-row"><div><b>Cash on delivery</b><small className="field-hint">The rider collects cash at the door.</small></div><Switch checked={Boolean(cash.cash_on_delivery_enabled)} disabled={act.busy} label="Cash on delivery" onChange={(next) => void setGateway({ cash_on_delivery_enabled: next }, `Cash on delivery turned ${next ? "on" : "off"}.`)} /></div>
          <p className="field-hint">At least one way to pay must stay on.</p>
        </div>
      </details>
      <section className="my-account"><h2>My account</h2><SessionsPanel afterSignOutPath="/admin/login" /></section>

      {changes > 0 && <div className="save-bar" role="region" aria-label="Unsaved changes"><span><b>{changes}</b> unsaved {changes === 1 ? "change" : "changes"}</span><span className="action-row"><button type="button" className="outline-button" onClick={discard} disabled={act.busy}>Discard</button><button type="button" className="gold-button" onClick={() => void save()} disabled={act.busy}>{act.busy ? "Saving…" : "Save changes"}</button></span></div>}
    </div>
  );
}
