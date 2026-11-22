"use client";
import Link from "next/link";
import { ArrowRight, ShoppingBag } from "lucide-react";
import { money } from "@/lib/api";
import { useCart } from "@/lib/cart";

/** One tap from anywhere you add food: "2 items · ₹340  View cart". Hidden while the cart is empty. */
export function CartBar() {
  const { count, estimatedTotal } = useCart();
  if (count === 0) return null;
  return <Link href="/cart" className="cart-bar" aria-label={`View cart, ${count} items, ${money(estimatedTotal)}`}>
    <span className="cart-bar-info"><ShoppingBag size={22} aria-hidden="true" /><span><strong>{count} {count === 1 ? "item" : "items"}</strong><small>{money(estimatedTotal)}</small></span></span>
    <span className="cart-bar-cta">View cart <ArrowRight size={18} aria-hidden="true" /></span>
  </Link>;
}
