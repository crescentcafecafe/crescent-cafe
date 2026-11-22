import type { SavedAddress } from "@/lib/models";

/** The address the customer picked in the header. Kept for the browser session and used to pre-fill checkout. */
export type DeliverTo = {
  id?: string; label: string; line1: string; line2?: string; landmark?: string; city?: string; postal_code: string;
  latitude?: number; longitude?: number; source?: "gps" | "pin" | "manual";
};

export const DELIVER_TO_KEY = "cc_deliver_to";

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** Parses what was stored; anything malformed becomes null so a bad value can never break the page. */
export function parseDeliverTo(raw: string | null): DeliverTo | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    const line1 = str(v.line1)?.trim(); const postal = str(v.postal_code)?.trim();
    if (!line1 || !postal) return null;
    const source = v.source === "gps" || v.source === "pin" || v.source === "manual" ? v.source : undefined;
    return { id: str(v.id), label: str(v.label)?.trim() || "Delivery address", line1, line2: str(v.line2), landmark: str(v.landmark), city: str(v.city), postal_code: postal, latitude: num(v.latitude), longitude: num(v.longitude), source };
  } catch { return null; }
}

export function readDeliverTo(): DeliverTo | null {
  try { return parseDeliverTo(window.sessionStorage.getItem(DELIVER_TO_KEY)); } catch { return null; }
}
export function writeDeliverTo(value: DeliverTo | null) {
  try { if (value) window.sessionStorage.setItem(DELIVER_TO_KEY, JSON.stringify(value)); else window.sessionStorage.removeItem(DELIVER_TO_KEY); } catch { /* private mode: the choice just is not remembered */ }
}

/** "Home · 12 MG Road" for the header. */
export function shortLabel(d: DeliverTo): string {
  const label = d.label && d.label !== "Delivery address" ? `${d.label} · ` : "";
  return `${label}${d.line1}`;
}

export function fromSaved(a: SavedAddress): DeliverTo {
  return {
    id: a.id, label: a.label[0].toUpperCase() + a.label.slice(1), line1: a.line1, line2: a.line2 || undefined, landmark: a.landmark || undefined, city: a.city || undefined, postal_code: a.postal_code,
    latitude: a.latitude ?? undefined, longitude: a.longitude ?? undefined, source: a.location_source === "pin" ? "pin" : a.latitude != null ? "gps" : "manual",
  };
}
