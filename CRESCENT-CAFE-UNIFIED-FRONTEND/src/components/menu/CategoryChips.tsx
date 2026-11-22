"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { SafeImage } from "@/components/ui/SafeImage";

const categoryAssets: Record<string, string> = {
  burgers: "/assets/categories/burger.jpg", burger: "/assets/categories/burger.jpg", pizza: "/assets/categories/pizza.jpg", snacks: "/assets/categories/snacks.jpg",
  drinks: "/assets/categories/drinks.jpg", desserts: "/assets/categories/desserts.jpg",
};
/** A category photo only when we really have one for that name. No photo means a plain text chip. */
export const categoryAsset = (name: string): string | null => categoryAssets[name.trim().toLowerCase()] ?? null;

export type ChipCategory = { id: string; name: string };

/**
 * Sticky row of category chips under the search bar.
 * On the menu page a chip scrolls to its section; on the home page a chip opens that section of the menu.
 */
export function CategoryChips({ categories, activeId, mode, onSelect }: { categories: ChipCategory[]; activeId: string | null; mode: "scroll" | "link"; onSelect?: (id: string) => void }) {
  const barRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!activeId) return;
    const chip = barRef.current?.querySelector<HTMLElement>(`[data-chip="${activeId}"]`);
    chip?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [activeId]);
  if (categories.length === 0) return null;
  return <nav className="chip-bar" aria-label="Menu categories" ref={barRef}>
    {categories.map((c) => {
      const photo = categoryAsset(c.name);
      const inner = <>{photo && <SafeImage src={photo} alt="" width={56} height={56} />}<span>{c.name}</span></>;
      const cls = `chip${activeId === c.id ? " active" : ""}`;
      return mode === "link"
        ? <Link key={c.id} data-chip={c.id} className={cls} href={`/menu#cat-${c.id}`}>{inner}</Link>
        : <button key={c.id} type="button" data-chip={c.id} className={cls} aria-current={activeId === c.id ? "true" : undefined} onClick={() => onSelect?.(c.id)}>{inner}</button>;
    })}
  </nav>;
}
