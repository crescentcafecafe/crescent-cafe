"use client";
import { Minus, Plus } from "lucide-react";
import { money } from "@/lib/api";
import { useCart } from "@/lib/cart";
import type { MenuItem } from "@/lib/types";
import { FoodImage } from "@/components/menu/FoodImage";

type Add = (item: MenuItem, variant?: string, addons?: string[]) => void;

/** One food item. Simple items get Add, which turns into a − 1 + stepper; items with sizes or extras open their sheet. */
export function FoodCard({ item, onOpen, add, priority }: { item: MenuItem; onOpen: (item: MenuItem) => void; add: Add; priority?: boolean }) {
  const { lines, setQuantity } = useCart();
  const firstVariant = (item.variants || []).find((v) => v.is_available && !v.is_archived);
  const hasOptions = Boolean(item.variants?.length || item.addons?.length);
  const line = hasOptions ? undefined : lines.find((l) => l.item.id === item.id);
  const inCart = lines.filter((l) => l.item.id === item.id).reduce((n, l) => n + l.quantity, 0);
  return <article className={`food-card${item.is_available ? "" : " unavailable"}`}>
    <button type="button" className="food-card-media" onClick={() => onOpen(item)} aria-label={`View ${item.name}`}>
      <FoodImage item={item} sizes="(max-width: 700px) 50vw, 320px" priority={priority} />
      {!item.is_available && <span className="sold-out-overlay">Sold out</span>}
    </button>
    <div className="food-card-body">
      <h3 title={item.name}>{item.is_veg != null && <span className={`veg-dot ${item.is_veg ? "veg" : "nonveg"}`} role="img" aria-label={item.is_veg ? "Vegetarian" : "Non-vegetarian"} />}{item.name}</h3>
      <div className="food-meta"><span className="food-price">{hasOptions && "From "}{money(firstVariant?.price_paise ?? item.price_paise)}</span>
        {!item.is_available ? null
          : line ? <div className="stepper" role="group" aria-label={`${item.name} quantity`}><button type="button" onClick={() => setQuantity(line.key, line.quantity - 1)} aria-label={`Remove one ${item.name}`}><Minus size={16} /></button><b aria-live="polite">{line.quantity}</b><button type="button" onClick={() => setQuantity(line.key, line.quantity + 1)} aria-label={`Add one more ${item.name}`}><Plus size={16} /></button></div>
          : <button type="button" className="add-button" onClick={() => (hasOptions ? onOpen(item) : add(item))} aria-label={`Add ${item.name}`}>Add{inCart > 0 ? ` · ${inCart}` : ""}</button>}
      </div>
      {hasOptions && item.is_available && <small className="muted">Customisable</small>}
    </div>
  </article>;
}
