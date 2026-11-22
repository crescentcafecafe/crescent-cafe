/** Offer form rules and wording. Pure functions so they can be tested without a screen. */
import { bpsToPercent, money, percentToBps, rupeesToPaise } from "@/lib/format";

export type OfferDraft = { name: string; type: "percent" | "fixed"; value: string; min: string; code: string; cap: string; total: string; per: string; description: string };
export type OfferField = "name" | "value" | "min" | "code" | "cap" | "total" | "per";
export type OfferErrors = Partial<Record<OfferField, string>>;

export const emptyDraft = (): OfferDraft => ({ name: "", type: "percent", value: "", min: "", code: "", cap: "", total: "", per: "", description: "" });

const wholeNumber = (s: string) => /^\d+$/.test(s.trim()) && Number(s) >= 1;

/** Every problem at once, keyed by field. Only the field that matches the chosen discount type is checked. */
export function validateOffer(d: OfferDraft, opts: { isNew: boolean }): OfferErrors {
  const e: OfferErrors = {};
  if (!d.name.trim()) e.name = "Give the offer a name, for example “Weekend 20% off”.";
  if (d.type === "percent") {
    const bps = percentToBps(d.value);
    if (bps === null || bps <= 0) e.value = "Enter a percentage between 1 and 100.";
  } else if ((rupeesToPaise(d.value) ?? 0) <= 0) e.value = "Enter the rupee amount to take off, for example 50.";
  if (d.min.trim() && rupeesToPaise(d.min) === null) e.min = "Enter a rupee amount, or leave this empty.";
  if (opts.isNew && d.code.trim() && !/^[A-Za-z0-9_-]{3,40}$/.test(d.code.trim())) e.code = "Use 3 to 40 letters, numbers, - or _ with no spaces.";
  if (d.cap.trim() && (rupeesToPaise(d.cap) ?? 0) <= 0) e.cap = "Enter a rupee amount, or leave this empty.";
  if (d.total.trim() && !wholeNumber(d.total)) e.total = "Enter a whole number, or leave this empty.";
  if (d.per.trim() && !wholeNumber(d.per)) e.per = "Enter a whole number, or leave this empty.";
  return e;
}

/** Plain-words preview shown under the form: what the customer will get. */
export function offerPreview(d: OfferDraft): string {
  const bps = d.type === "percent" ? percentToBps(d.value) : null;
  const paise = d.type === "fixed" ? rupeesToPaise(d.value) : null;
  if (!bps && !paise) return "Enter the discount to see how it reads for customers.";
  const what = d.type === "percent" ? `${bpsToPercent(bps)}% off` : `${money(paise)} off`;
  const min = rupeesToPaise(d.min) ?? 0;
  const cap = d.type === "percent" ? rupeesToPaise(d.cap) ?? 0 : 0;
  const parts = [`Customers get ${what}${min > 0 ? ` orders above ${money(min)}` : " their order"}`];
  if (cap > 0) parts.push(`(up to ${money(cap)} off)`);
  parts.push(d.code.trim() ? `with code ${d.code.trim().toUpperCase()}.` : "automatically, no code needed.");
  return parts.join(" ").replace(" (", " (");
}

export function discountLabel(o: { discount_type: "percent" | "fixed"; value: number }): string {
  return o.discount_type === "percent" ? `${bpsToPercent(o.value)}% off` : `${money(o.value)} off`;
}

export function conditionsLine(o: { min_order_paise?: number; max_discount_paise?: number | null; discount_type: "percent" | "fixed" }): string {
  const bits: string[] = [];
  if ((o.min_order_paise ?? 0) > 0) bits.push(`Orders above ${money(o.min_order_paise)}`);
  if (o.discount_type === "percent" && (o.max_discount_paise ?? 0) > 0) bits.push(`up to ${money(o.max_discount_paise)} off`);
  return bits.length ? bits.join(" · ") : "Any order";
}
