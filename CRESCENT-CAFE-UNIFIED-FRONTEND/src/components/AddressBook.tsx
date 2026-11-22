"use client";
import { useState } from "react";
import { MapPin, Pencil, Star, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { useDialogs } from "@/lib/dialogs";
import { EmptyState, Feedback } from "@/components/ui/ui";
import { Modal } from "@/components/ui/Modal";
import { LocationPicker } from "@/components/LocationPicker";
import type { PickedLocation } from "@/components/LocationPicker";
import type { SavedAddress } from "@/lib/models";

const MAX_ADDRESSES = 10;
const LABELS = [{ value: "home", label: "Home" }, { value: "work", label: "Work" }, { value: "other", label: "Other" }] as const;

export function addressLine(a: Pick<SavedAddress, "line1" | "line2" | "landmark" | "city" | "postal_code">) {
  return [a.line1, a.line2, a.landmark, a.city, a.postal_code].filter(Boolean).join(", ");
}

type Draft = {
  label: SavedAddress["label"]; line1: string; line2: string; landmark: string; city: string; postal_code: string; is_default: boolean;
  latitude: number | null; longitude: number | null; accuracy_m: number | null; location_source: "gps" | "pin" | "manual";
};

const blank: Draft = { label: "home", line1: "", line2: "", landmark: "", city: "", postal_code: "", is_default: false, latitude: null, longitude: null, accuracy_m: null, location_source: "manual" };

const fromSaved = (a: SavedAddress): Draft => ({
  label: a.label, line1: a.line1, line2: a.line2 ?? "", landmark: a.landmark ?? "", city: a.city ?? "", postal_code: a.postal_code, is_default: a.is_default,
  latitude: a.latitude ?? null, longitude: a.longitude ?? null, accuracy_m: null,
  location_source: a.latitude != null && a.longitude != null ? (a.location_source === "pin" ? "pin" : "gps") : "manual",
});

/** Request body for POST / PATCH. Coordinates are sent (or cleared) together with the address text. */
function body(d: Draft) {
  const pinned = d.latitude != null && d.longitude != null;
  return {
    label: d.label, line1: d.line1.trim(), line2: d.line2.trim() || null, landmark: d.landmark.trim() || null, city: d.city.trim() || null,
    postal_code: d.postal_code.trim(), is_default: d.is_default,
    latitude: pinned ? d.latitude : null, longitude: pinned ? d.longitude : null, location_source: pinned ? d.location_source : "manual",
  };
}

function AddressEditor({ title, submitLabel, initial, onClose, onSave }: { title: string; submitLabel: string; initial: Draft; onClose: () => void; onSave: (d: Draft) => void }) {
  const [d, setD] = useState<Draft>(initial);
  const [error, setError] = useState("");
  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setD((prev) => ({ ...prev, [key]: value }));
  const point = d.latitude != null && d.longitude != null ? { latitude: d.latitude, longitude: d.longitude, accuracy_m: d.accuracy_m } : null;

  const applyPicked = (p: PickedLocation) => {
    setD((prev) => ({
      ...prev, latitude: p.point.latitude, longitude: p.point.longitude, accuracy_m: p.point.accuracy_m, location_source: p.source,
      ...(p.address ? { line1: p.address.line1 || prev.line1, city: p.address.city || prev.city, postal_code: p.address.postal_code || prev.postal_code, line2: prev.line2.trim() ? prev.line2 : p.address.line2 || prev.line2 } : {}),
    }));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (d.line1.trim().length < 3) { setError("Enter your house / flat and street (at least 3 characters)."); return; }
    if (d.postal_code.trim().length < 3) { setError("Enter your postal code."); return; }
    onSave(d);
  };

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={submit} noValidate className="dialog-form">
        <LocationPicker point={point} source={d.location_source} onPick={applyPicked} onClear={() => setD((prev) => ({ ...prev, latitude: null, longitude: null, accuracy_m: null, location_source: "manual" }))} />
        <div className="field"><label htmlFor="addr-label">Label</label><select id="addr-label" value={d.label} onChange={(e) => set("label", e.target.value as Draft["label"])}>{LABELS.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}</select></div>
        <div className="field"><label htmlFor="addr-line1">Address line 1</label><input id="addr-line1" value={d.line1} maxLength={200} placeholder="House / flat, street" onChange={(e) => set("line1", e.target.value)} /></div>
        <div className="field"><label htmlFor="addr-line2">Address line 2 (optional)</label><input id="addr-line2" value={d.line2} maxLength={200} onChange={(e) => set("line2", e.target.value)} /></div>
        <div className="field"><label htmlFor="addr-landmark">Landmark (optional)</label><input id="addr-landmark" value={d.landmark} maxLength={200} onChange={(e) => set("landmark", e.target.value)} /></div>
        <div className="field"><label htmlFor="addr-city">City</label><input id="addr-city" value={d.city} maxLength={80} onChange={(e) => set("city", e.target.value)} /></div>
        <div className="field"><label htmlFor="addr-postal">Postal code</label><input id="addr-postal" value={d.postal_code} maxLength={12} inputMode="numeric" onChange={(e) => set("postal_code", e.target.value)} /></div>
        <label className="field" style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={d.is_default} onChange={(e) => set("is_default", e.target.checked)} /> Use as my default address</label>
        {error && <div className="error-box" role="alert">{error}</div>}
        <div className="dialog-actions">
          <button type="button" className="outline-button" onClick={onClose}>Cancel</button>
          <button type="submit" className="gold-button">{submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}

/** Saved delivery addresses (backend: /customers/me/addresses, up to 10). Orders keep their own copy, so edits never change past orders. */
export function AddressBook() {
  const list = useApi<SavedAddress[]>("/customers/me/addresses");
  const act = useAction(list.reload);
  const dialogs = useDialogs();
  const rows = list.data ?? [];
  const [editor, setEditor] = useState<{ existing: SavedAddress | null } | null>(null);

  const save = async (d: Draft) => {
    const existing = editor?.existing ?? null;
    setEditor(null);
    if (existing) await act.run(() => api(`/customers/me/addresses/${existing.id}`, { method: "PATCH", body: JSON.stringify(body(d)) }), "Address updated.");
    else await act.run(() => api("/customers/me/addresses", { method: "POST", body: JSON.stringify(body(d)) }), "Address saved.");
  };
  const makeDefault = (a: SavedAddress) => act.run(() => api(`/customers/me/addresses/${a.id}`, { method: "PATCH", body: JSON.stringify({ is_default: true }) }), "Default address changed.");
  const remove = async (a: SavedAddress) => {
    const ok = await dialogs.confirm({ title: "Delete this address?", message: addressLine(a), confirmLabel: "Delete", danger: true });
    if (ok) await act.run(() => api(`/customers/me/addresses/${a.id}`, { method: "DELETE" }), "Address deleted.");
  };

  return (
    <section aria-label="Saved addresses">
      <div className="portal-card-title"><h2 style={{ margin: 0, fontSize: 18 }}>Saved addresses</h2><button className="small-button primary" disabled={act.busy || rows.length >= MAX_ADDRESSES} onClick={() => setEditor({ existing: null })}>+ Add address</button></div>
      <Feedback loading={list.loading} busy={act.busy} error={list.error || act.error} success={act.success} />
      {!list.loading && rows.length === 0 && !list.error && <EmptyState title="No saved addresses">Save one here to fill it in with one tap at checkout.</EmptyState>}
      <div className="portal-list">
        {rows.map((a) => (
          <div className="notice" key={a.id} style={{ display: "grid", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
              <b style={{ textTransform: "capitalize" }}><MapPin size={14} style={{ display: "inline", marginRight: 4 }} />{a.label}</b>
              {a.is_default && <span className="status-pill success"><Star size={11} /> Default</span>}
            </div>
            <span style={{ fontSize: 13 }}>{addressLine(a)}</span>
            {a.latitude != null && a.longitude != null
              ? <small className="muted"><MapPin size={11} style={{ display: "inline" }} /> Exact location saved{a.location_source === "gps" ? " from GPS" : ""}</small>
              : <small className="muted">No map pin yet. Edit and tap “Use my current location” so the rider finds you faster.</small>}
            <div className="action-row">
              <button className="small-button" disabled={act.busy} onClick={() => setEditor({ existing: a })}><Pencil size={12} /> Edit</button>
              {!a.is_default && <button className="small-button" disabled={act.busy} onClick={() => void makeDefault(a)}>Make default</button>}
              <button className="small-button danger" disabled={act.busy} onClick={() => void remove(a)}><Trash2 size={12} /> Delete</button>
            </div>
          </div>
        ))}
      </div>
      {rows.length >= MAX_ADDRESSES && <p className="muted" style={{ fontSize: 12 }}>You have reached the limit of {MAX_ADDRESSES} saved addresses. Delete one to add another.</p>}
      {editor && <AddressEditor key={editor.existing?.id ?? "new"} title={editor.existing ? "Edit address" : "Add an address"} submitLabel={editor.existing ? "Save changes" : "Save address"} initial={editor.existing ? fromSaved(editor.existing) : blank} onClose={() => setEditor(null)} onSave={(d) => void save(d)} />}
    </section>
  );
}
