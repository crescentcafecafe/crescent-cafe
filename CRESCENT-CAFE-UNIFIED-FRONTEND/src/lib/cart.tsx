"use client";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { CartLine, MenuItem } from "@/lib/types";

type CartContextValue = { lines: CartLine[]; count: number; estimatedTotal: number; add: (item: MenuItem, variantId?: string, addonIds?: string[]) => void; setQuantity: (key: string, quantity: number) => void; remove: (key: string) => void; clear: () => void };
const CartContext = createContext<CartContextValue | null>(null);
function lineKey(item: MenuItem, variantId?: string, addonIds: string[] = []) { return [item.id, variantId || "base", [...addonIds].sort().join(",")].join(":"); }
export function CartProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  useEffect(() => { try { const raw = sessionStorage.getItem("cc_cart"); if (raw) setLines(JSON.parse(raw)); } catch { /* ignore malformed old cart */ } }, []);
  useEffect(() => { try { sessionStorage.setItem("cc_cart", JSON.stringify(lines)); } catch { /* storage may be disabled */ } }, [lines]);
  const add = useCallback((item: MenuItem, variantId?: string, addonIds: string[] = []) => {
    const key = lineKey(item, variantId, addonIds);
    setLines((prev) => { const found = prev.find((l) => l.key === key); return found ? prev.map((l) => l.key === key ? { ...l, quantity: Math.min(50, l.quantity + 1) } : l) : [...prev, { key, item, variantId, addonIds, quantity: 1 }]; });
  }, []);
  const setQuantity = useCallback((key: string, quantity: number) => setLines((prev) => quantity <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => l.key === key ? { ...l, quantity: Math.min(50, quantity) } : l)), []);
  const remove = useCallback((key: string) => setLines((prev) => prev.filter((l) => l.key !== key)), []);
  const clear = useCallback(() => setLines([]), []);
  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const estimatedTotal = lines.reduce((sum, l) => {
    const variant = l.item.variants?.find((v) => v.id === l.variantId);
    const addons = (l.item.addons || []).filter((a) => l.addonIds.includes(a.id)).reduce((s, a) => s + a.price_paise, 0);
    return sum + ((variant?.price_paise ?? l.item.price_paise) + addons) * l.quantity;
  }, 0);
  const value = useMemo(() => ({ lines, count, estimatedTotal, add, setQuantity, remove, clear }), [lines, count, estimatedTotal, add, setQuantity, remove, clear]);
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
export function useCart() { const ctx = useContext(CartContext); if (!ctx) throw new Error("useCart must be used inside CartProvider"); return ctx; }
