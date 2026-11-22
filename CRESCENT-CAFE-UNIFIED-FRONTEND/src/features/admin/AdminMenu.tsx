"use client";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { api } from "@/lib/api";
import { money } from "@/lib/format";
import { useDialogs } from "@/lib/dialogs";
import { usePage } from "@/features/portal/usePage";
import { Feedback } from "@/components/ui/ui";
import { RowSkeleton, useDelayedFlag } from "@/components/ui/Skeleton";
import { FoodImage } from "@/components/menu/FoodImage";
import { Sheet } from "@/components/ui/Sheet";
import { ItemEditor } from "@/features/admin/ItemEditor";
import type { EditorItem, Send } from "@/features/admin/ItemEditor";
import type { AdminCategory, AdminMenu as MenuData } from "@/lib/models";

type Row = EditorItem & { category_name: string };

/** On / off switch. Used for "Available today" so the most common job is one tap. */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} className={`switch${checked ? " on" : ""}`} onClick={() => onChange(!checked)}><span /></button>;
}

export function AdminMenu() {
  const page = usePage<MenuData>("/admin/menu");
  const dialogs = useDialogs();
  const { act } = page;
  const cats = useMemo(() => page.data?.categories ?? [], [page.data]);
  const items = useMemo<Row[]>(() => cats.flatMap((c) => (c.items ?? []).map((item) => ({ ...item, category_name: c.name }))), [cats]);
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [manageCats, setManageCats] = useState(false);
  const showSkeleton = useDelayedFlag(page.status.loading && !page.data);

  const send: Send = (path, method, body, message) => act.run(() => api(path, { method, ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}) }), message);
  // Keep the open editor in step with fresh data after a save.
  const liveEditing = editing && editing !== "new" ? items.find((i) => i.id === editing.id) ?? editing : editing;

  const q = search.trim().toLowerCase();
  const visible = items.filter((i) => (showArchived ? true : !i.is_archived) && (catFilter === "all" || i.category_id === catFilter) && (!q || `${i.name} ${i.description ?? ""}`.toLowerCase().includes(q)));
  const archivedCount = items.filter((i) => i.is_archived).length;

  const addCategory = async () => {
    const v = await dialogs.form({ title: "New category", submitLabel: "Create category", fields: [{ name: "name", label: "Category name", required: true, maxLength: 80 }] });
    if (v) await send("/admin/menu/categories", "POST", { name: v.name, sort_order: cats.length, is_active: true }, "Category created.");
  };
  const editCategory = async (c: AdminCategory) => {
    const v = await dialogs.form({ title: "Edit category", fields: [{ name: "name", label: "Category name", required: true, defaultValue: c.name, maxLength: 80 }, { name: "description", label: "Description", type: "textarea", defaultValue: c.description ?? "", maxLength: 300 }, { name: "active", label: "Visible to customers", type: "select", defaultValue: c.is_active === false ? "no" : "yes", options: [{ value: "yes", label: "Yes, visible" }, { value: "no", label: "No, hidden" }] }] });
    if (v) await send(`/admin/menu/categories/${c.id}`, "PATCH", { name: v.name, description: v.description || null, is_active: v.active === "yes" }, "Category updated.");
  };
  const moveCategory = async (index: number, delta: number) => {
    const ids = cats.map((c) => c.id); const j = index + delta; if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    await send("/admin/menu/categories/reorder", "POST", { ids }, "Order saved.");
  };

  return (
    <div className="portal-list">
      <Feedback {...page.status} loading={false} />
      <div className="admin-toolbar">
        <div className="searchbar compact"><Search size={20} aria-hidden="true" /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search food items" aria-label="Search food items" />{search && <button type="button" aria-label="Clear search" onClick={() => setSearch("")}><X size={20} /></button>}</div>
        <button type="button" className="gold-button" onClick={() => (cats.length ? setEditing("new") : act.setError("Create a category first, then add food items."))}>+ Add item</button>
      </div>
      <nav className="chip-bar flat" aria-label="Filter by category">
        <button type="button" className={`chip${catFilter === "all" ? " active" : ""}`} onClick={() => setCatFilter("all")}>All <span className="chip-count">{items.filter((i) => !i.is_archived).length}</span></button>
        {cats.map((c) => <button key={c.id} type="button" className={`chip${catFilter === c.id ? " active" : ""}`} onClick={() => setCatFilter(c.id)}>{c.name}{c.is_active === false && <span className="chip-tag">Hidden</span>}</button>)}
        <button type="button" className="chip ghost" onClick={() => setManageCats(true)}>Manage categories</button>
      </nav>

      {page.status.loading && !page.data ? (showSkeleton ? <RowSkeleton rows={4} /> : <div style={{ minHeight: 240 }} />)
        : visible.length === 0 ? <div className="empty-state"><strong>{items.length === 0 ? "Your menu is empty" : "No items match"}</strong>{items.length === 0 ? (cats.length === 0 ? "Add your first category, then your first food item." : "Add your first food item.") : "Try a different search or category."}<div className="action-row" style={{ justifyContent: "center", marginTop: 12 }}>{cats.length === 0 && <button type="button" className="gold-button" onClick={() => void addCategory()}>Add a category</button>}{cats.length > 0 && items.length === 0 && <button type="button" className="gold-button" onClick={() => setEditing("new")}>Add a food item</button>}</div></div>
        : <ul className="item-list" aria-label="Menu items">{visible.map((it) => (
          <li key={it.id} className={`item-card${it.is_archived ? " archived" : ""}`}>
            <button type="button" className="item-open" onClick={() => setEditing(it)} aria-label={`Edit ${it.name}`}>
              <span className="item-thumb frame-43"><FoodImage item={it} width={96} height={72} /></span>
              <span className="item-info"><b>{it.name}</b><span>{money(it.price_paise)} · {it.category_name}</span>{(it.variants?.length || it.addons?.length) ? <small>{(it.variants ?? []).filter((x) => !x.is_archived).length} sizes · {(it.addons ?? []).filter((x) => !x.is_archived).length} extras</small> : null}</span>
            </button>
            {it.is_archived ? <span className="status-pill">Archived</span>
              : <label className="item-switch"><span>{it.is_available ? "Available" : "Sold out"}</span><Switch checked={it.is_available} disabled={act.busy} label={`${it.name} available today`} onChange={(next) => void send(`/admin/menu/items/${it.id}/availability`, "PUT", { is_available: next }, next ? "Item is available again." : "Marked as sold out.")} /></label>}
          </li>))}</ul>}
      {archivedCount > 0 && <button type="button" className="text-link" style={{ justifySelf: "start" }} onClick={() => setShowArchived((v) => !v)}>{showArchived ? "Hide archived items" : `Show ${archivedCount} archived ${archivedCount === 1 ? "item" : "items"}`}</button>}

      {liveEditing && <ItemEditor key={liveEditing === "new" ? "new" : liveEditing.id} item={liveEditing === "new" ? null : liveEditing} categories={cats} defaultCategoryId={catFilter !== "all" ? catFilter : undefined} busy={act.busy} send={send} setError={act.setError} onClose={() => setEditing(null)} />}

      <Sheet open={manageCats} title="Categories" onClose={() => setManageCats(false)} footer={<button type="button" className="gold-button" onClick={() => void addCategory()}>+ Add category</button>}>
        {cats.length === 0 ? <p className="field-hint">No categories yet.</p> : cats.map((c, i) => (
          <div className="option-row" key={c.id}>
            <span><b>{c.name}</b>{c.is_active === false ? " · hidden" : ""}<small className="muted" style={{ display: "block" }}>{(c.items ?? []).filter((x) => !x.is_archived).length} items</small></span>
            <span className="action-row">
              <button type="button" className="small-button" aria-label={`Move ${c.name} up`} disabled={act.busy || i === 0} onClick={() => void moveCategory(i, -1)}>Up</button>
              <button type="button" className="small-button" aria-label={`Move ${c.name} down`} disabled={act.busy || i === cats.length - 1} onClick={() => void moveCategory(i, 1)}>Down</button>
              <button type="button" className="small-button" disabled={act.busy} onClick={() => void editCategory(c)}>Edit</button>
            </span>
          </div>))}
      </Sheet>
    </div>
  );
}
