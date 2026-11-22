"use client";
import { useRef, useState } from "react";
import { money, paiseToRupees, rupeesToPaise } from "@/lib/format";
import { formatBytes, resizeForUpload } from "@/lib/image-resize";
import { useDialogs } from "@/lib/dialogs";
import { Sheet } from "@/components/ui/Sheet";
import { ErrorSummary, focusField, TextAreaField, TextField } from "@/components/ui/Field";
import { FoodImage } from "@/components/menu/FoodImage";
import type { AdminCategory } from "@/lib/models";
import type { Addon, MenuItem, Variant } from "@/lib/types";

export type Send = (path: string, method: string, body: unknown, message: string) => Promise<boolean>;
export type EditorItem = MenuItem & { category_name?: string };

type Errors = { name?: string; price?: string; category?: string; prep?: string };

/**
 * One editor for a food item: details, photo, sizes and extras, in one place.
 * Replaces the old row of seven buttons. A new item only shows Details; the rest unlock after it is saved.
 */
export function ItemEditor({ item, categories, defaultCategoryId, busy, send, setError, onClose }: {
  item: EditorItem | null; categories: AdminCategory[]; defaultCategoryId?: string; busy: boolean;
  send: Send; setError: (m: string) => void; onClose: () => void;
}) {
  const dialogs = useDialogs();
  const isNew = item === null;
  const [name, setName] = useState(item?.name ?? "");
  const [price, setPrice] = useState(item ? paiseToRupees(item.price_paise) : "");
  const [categoryId, setCategoryId] = useState(item?.category_id ?? defaultCategoryId ?? categories[0]?.id ?? "");
  const [description, setDescription] = useState(item?.description ?? "");
  const [prep, setPrep] = useState(item?.prep_minutes != null ? String(item.prep_minutes) : "");
  const [veg, setVeg] = useState<"" | "veg" | "nonveg">(item?.is_veg == null ? "" : item.is_veg ? "veg" : "nonveg");
  const [errors, setErrors] = useState<Errors>({});
  const [photoNote, setPhotoNote] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const save = async () => {
    const e: Errors = {};
    if (!name.trim()) e.name = "Enter the item name.";
    const paise = rupeesToPaise(price);
    if (paise === null) e.price = "Enter the price in rupees, for example 149.";
    if (!categoryId) e.category = "Choose a category.";
    const prepN = prep.trim() === "" ? null : Number(prep);
    if (prepN !== null && (!Number.isInteger(prepN) || prepN < 0 || prepN > 600)) e.prep = "Enter whole minutes, from 0 to 600.";
    setErrors(e);
    const first = (["name", "price", "category", "prep"] as const).find((k) => e[k]);
    if (first) { focusField(`ie-${first}`); return; }
    const body = { category_id: categoryId, name: name.trim(), description: description.trim() || null, price_paise: paise, prep_minutes: prepN, is_veg: veg === "" ? null : veg === "veg" };
    const ok = isNew
      ? await send("/admin/menu/items", "POST", { ...body, is_available: true, sort_order: 0 }, "Item created. Open it to add a photo, sizes or extras.")
      : await send(`/admin/menu/items/${item.id}`, "PATCH", body, "Item saved.");
    if (ok) onClose();
  };

  const onFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = event.target.files?.[0]; event.target.value = "";
    if (!picked || !item) return;
    const r = await resizeForUpload(picked);
    if (r.after > 5 * 1024 * 1024) { setError("Choose a picture smaller than 5 MB."); return; }
    setPhotoNote(r.changed ? `Photo made lighter: ${formatBytes(r.before)} to ${formatBytes(r.after)}.` : `Photo size: ${formatBytes(r.after)}.`);
    const form = new FormData(); form.append("file", r.file);
    await send(`/admin/menu/items/${item.id}/image`, "POST", form, "Photo uploaded.");
  };

  const archive = async () => {
    if (!item) return;
    const ok = await dialogs.confirm({ title: `Archive ${item.name}?`, message: "It disappears from the customer menu. You can restore it later.", confirmLabel: "Archive", danger: true });
    if (ok && await send(`/admin/menu/items/${item.id}`, "DELETE", null, "Item archived.")) onClose();
  };

  const editOption = async (kind: "variants" | "addons", o: Variant | Addon) => {
    const isAddon = kind === "addons"; const a = o as Addon;
    const v = await dialogs.form({ title: `Edit ${o.name}`, fields: [
      { name: "name", label: "Name", required: true, defaultValue: o.name, maxLength: 80 },
      { name: "price", label: "Price (₹)", type: "money", required: true, defaultValue: paiseToRupees(o.price_paise) },
      ...(isAddon ? [{ name: "max", label: "Most a guest can add", type: "number" as const, min: 1, max: 20, defaultValue: String(a.max_quantity ?? 1) }] : [])] });
    if (v) await send(`/admin/menu/${kind}/${o.id}`, "PATCH", { name: v.name, price_paise: rupeesToPaise(v.price), ...(isAddon && v.max ? { max_quantity: Number(v.max) } : {}) }, "Saved.");
  };
  const addOption = async (kind: "variants" | "addons") => {
    if (!item) return;
    const isAddon = kind === "addons";
    const v = await dialogs.form({ title: isAddon ? `Add an extra to ${item.name}` : `Add a size to ${item.name}`, submitLabel: isAddon ? "Add extra" : "Add size", fields: [
      { name: "name", label: isAddon ? "Extra name" : "Size name", required: true, placeholder: isAddon ? "Extra cheese" : "Regular, Large" },
      { name: "price", label: isAddon ? "Extra price (₹)" : "Price for this size (₹)", type: "money", required: true }] });
    if (!v) return;
    const list = isAddon ? item.addons ?? [] : item.variants ?? [];
    await send(`/admin/menu/items/${item.id}/${kind}`, "POST", { name: v.name, price_paise: rupeesToPaise(v.price), ...(isAddon ? { max_quantity: 1 } : {}), is_available: true, sort_order: list.length }, isAddon ? "Extra added." : "Size added.");
  };
  const optionRows = (kind: "variants" | "addons", list: Array<Variant | Addon>) => list.map((o) => (
    <div className="option-row" key={o.id}>
      <span><b>{o.name}</b> · {money(o.price_paise)}{o.is_archived ? " · archived" : !o.is_available ? " · paused" : ""}</span>
      <span className="action-row">
        <button type="button" className="small-button" disabled={busy} onClick={() => void editOption(kind, o)}>Edit</button>
        {!o.is_archived && <button type="button" className="small-button" disabled={busy} onClick={() => void send(`/admin/menu/${kind}/${o.id}`, "PATCH", { is_available: !o.is_available }, "Updated.")}>{o.is_available ? "Pause" : "Resume"}</button>}
        <button type="button" className="small-button" disabled={busy} onClick={() => void send(`/admin/menu/${kind}/${o.id}`, "PATCH", { is_archived: !o.is_archived }, o.is_archived ? "Restored." : "Archived.")}>{o.is_archived ? "Restore" : "Archive"}</button>
      </span>
    </div>));

  return (
    <Sheet open title={isNew ? "New food item" : item.name} onClose={onClose} wide
      footer={<><button type="button" className="outline-button" onClick={onClose}>Close</button><button type="button" className="gold-button" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : isNew ? "Create item" : "Save changes"}</button></>}>
      <ErrorSummary items={[{ id: "ie-name", message: errors.name }, { id: "ie-price", message: errors.price }, { id: "ie-category", message: errors.category }, { id: "ie-prep", message: errors.prep }]} />
      <section className="editor-block" aria-label="Details">
        <h3>Details</h3>
        <div className="form-grid">
          <div className="full"><TextField id="ie-name" label="Name" value={name} maxLength={160} onChange={(e) => { setName(e.target.value); setErrors((p) => ({ ...p, name: undefined })); }} error={errors.name} /></div>
          <TextField id="ie-price" label="Price (₹)" inputMode="decimal" value={price} placeholder="149" onChange={(e) => { setPrice(e.target.value); setErrors((p) => ({ ...p, price: undefined })); }} error={errors.price} />
          <div className="field has-error-slot">
            <label htmlFor="ie-category">Category</label>
            <select id="ie-category" value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setErrors((p) => ({ ...p, category: undefined })); }} aria-invalid={errors.category ? true : undefined}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}{c.is_active === false ? " (hidden)" : ""}</option>)}</select>
            {errors.category && <small className="field-error" role="alert">{errors.category}</small>}
          </div>
          <TextField id="ie-prep" label="Preparation time (minutes)" optional inputMode="numeric" value={prep} onChange={(e) => { setPrep(e.target.value); setErrors((p) => ({ ...p, prep: undefined })); }} error={errors.prep} hint="Used for the estimated time customers see." />
          <div className="field"><label htmlFor="ie-veg">Food type</label><select id="ie-veg" value={veg} onChange={(e) => setVeg(e.target.value as "" | "veg" | "nonveg")}><option value="">Not shown</option><option value="veg">Vegetarian</option><option value="nonveg">Non-vegetarian</option></select></div>
          <div className="full"><TextAreaField id="ie-description" label="Short description" optional value={description} maxLength={1000} onChange={(e) => setDescription(e.target.value)} /></div>
        </div>
      </section>
      {isNew ? <p className="field-hint">Save the item first. Then you can add a photo, sizes and extras.</p> : <>
        <section className="editor-block" aria-label="Photo">
          <h3>Photo</h3>
          <div className="photo-row">
            <div className="photo-preview frame-43"><FoodImage item={item} width={240} height={180} /></div>
            <div><button type="button" className="outline-button" disabled={busy} onClick={() => file.current?.click()}>{item.image_url ? "Change photo" : "Add a photo"}</button><p className="field-hint" style={{ margin: "8px 0 0" }}>{photoNote || "Photos are made lighter automatically before uploading."}</p></div>
          </div>
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void onFile(e)} aria-label="Choose food photo" />
        </section>
        <section className="editor-block" aria-label="Sizes">
          <h3>Sizes</h3>
          {(item.variants ?? []).length ? optionRows("variants", item.variants ?? []) : <p className="field-hint">No sizes. The item uses its price above.</p>}
          <button type="button" className="outline-button" disabled={busy} onClick={() => void addOption("variants")}>+ Add size</button>
        </section>
        <section className="editor-block" aria-label="Extras">
          <h3>Extras</h3>
          {(item.addons ?? []).length ? optionRows("addons", item.addons ?? []) : <p className="field-hint">No extras yet.</p>}
          <button type="button" className="outline-button" disabled={busy} onClick={() => void addOption("addons")}>+ Add extra</button>
        </section>
        <section className="editor-block danger-zone">
          {item.is_archived
            ? <button type="button" className="outline-button" disabled={busy} onClick={() => void send(`/admin/menu/items/${item.id}/restore`, "POST", null, "Item restored.").then((ok) => ok && onClose())}>Restore this item</button>
            : <button type="button" className="text-link danger-text" disabled={busy} onClick={() => void archive()}>Archive this item</button>}
        </section>
      </>}
    </Sheet>
  );
}
