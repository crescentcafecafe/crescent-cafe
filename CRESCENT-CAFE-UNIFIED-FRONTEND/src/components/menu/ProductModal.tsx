"use client";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { money } from "@/lib/api";
import { Modal } from "@/components/ui/Modal";
import { FoodImage } from "@/components/menu/FoodImage";
import type { MenuItem } from "@/lib/types";

export function ProductModal({ item, close, add }: { item: MenuItem; close: () => void; add: (item: MenuItem, variant?: string, addons?: string[]) => void }) {
  const variants = (item.variants || []).filter((v) => v.is_available && !v.is_archived);
  const addons = (item.addons || []).filter((a) => a.is_available && !a.is_archived);
  const [variant, setVariant] = useState(variants[0]?.id || "");
  const [selected, setSelected] = useState<string[]>([]);
  const price = variants.find((v) => v.id === variant)?.price_paise ?? item.price_paise;
  const total = price + addons.filter((a) => selected.includes(a.id)).reduce((s, a) => s + a.price_paise, 0);
  return <Modal title={item.name} onClose={close}>
    <div className="product-image frame-43"><FoodImage item={item} width={560} height={420} sizes="(max-width: 600px) 90vw, 520px" /></div>
    <p className="description">{item.description || "Freshly prepared at Crescent Cafe."}</p>
    {variants.length > 0 && <div style={{ marginBottom: 14 }}><strong>Choose size</strong><div className="portal-list" style={{ marginTop: 8 }}>{variants.map((v) => <label key={v.id} className="outline-button" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span><input type="radio" name="variant" checked={variant === v.id} onChange={() => setVariant(v.id)} /> {v.name}</span><b>{money(v.price_paise)}</b></label>)}</div></div>}
    {addons.length > 0 && <div style={{ marginBottom: 16 }}><strong>Add extras</strong><div className="portal-list" style={{ marginTop: 8 }}>{addons.map((a) => <label key={a.id} className="outline-button" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><span><input type="checkbox" checked={selected.includes(a.id)} onChange={(e) => setSelected((p) => e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id))} /> {a.name}</span><b>{money(a.price_paise)}</b></label>)}</div></div>}
    <button className="gold-button" style={{ width: "100%" }} onClick={() => { add(item, variant || undefined, selected); close(); }}>Add to cart · {money(total)} <ArrowRight size={18} /></button>
  </Modal>;
}
