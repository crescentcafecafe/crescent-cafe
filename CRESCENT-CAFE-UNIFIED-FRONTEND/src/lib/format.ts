/** Pure formatting and parsing helpers. No React, no browser APIs, safe to unit test. */

export function money(paise?: number | null, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 0 }).format((Number(paise) || 0) / 100);
}

/** Like money() but always shows paise, for cash handling where ₹49.50 must not display as ₹50. */
export function moneyExact(paise?: number | null, currency = "INR") {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 }).format((Number(paise) || 0) / 100);
}

export function formatDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

/** "out_for_delivery" -> "out for delivery" */
export function humanize(value?: string | null) {
  return String(value ?? "").replaceAll("_", " ").trim();
}

/**
 * Rupees typed by a person -> integer paise. Accepts "149", "149.5", "1,499.00".
 * Returns null for blanks, negatives, text, or more than two decimals, so callers never send a guess.
 */
export function rupeesToPaise(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  const text = String(input).trim().replace(/,/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  return Math.round(Number(text) * 100);
}

export function paiseToRupees(paise?: number | null) {
  const value = (Number(paise) || 0) / 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** Percent typed by a person -> basis points (20 -> 2000, 5.25 -> 525). Null when invalid or above max. */
export function percentToBps(input: string | number | null | undefined, max = 100): number | null {
  if (input === null || input === undefined) return null;
  const text = String(input).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const value = Number(text);
  return value > max ? null : Math.round(value * 100);
}

export function bpsToPercent(bps?: number | null) {
  const value = (Number(bps) || 0) / 100;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

/** Local calendar date as YYYY-MM-DD, offset by whole days (negative = past). */
export function isoDate(offsetDays = 0, from: Date = new Date()) {
  const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + offsetDays);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Whole days between two YYYY-MM-DD strings (end - start). */
export function daysBetween(start: string, end: string) {
  const a = Date.parse(`${start}T00:00:00Z`);
  const b = Date.parse(`${end}T00:00:00Z`);
  return Math.round((b - a) / 86_400_000);
}

/** Phone number cleaned for APIs: keeps digits and a leading +. */
export function cleanPhone(input: string) {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  return trimmed.startsWith("+") ? `+${digits}` : digits;
}
