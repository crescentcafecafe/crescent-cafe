/**
 * Delivery time estimate, worked out on the phone from what the cafe already tells us.
 * The server does not send an ETA, so this is a rough range, always worded as "about".
 */
export type EtaItem = { prep_minutes?: number | null };
export type Eta = { low: number; high: number; label: string };

export const DEFAULT_TRAVEL_MINUTES = 20;
const SPREAD = 10;

/** Longest prep time of the given items, or null if none of them has one. */
export function longestPrep(items: EtaItem[]): number | null {
  const times = items.map((i) => i.prep_minutes ?? 0).filter((m) => Number.isFinite(m) && m > 0);
  return times.length ? Math.max(...times) : null;
}

/** Rounds to the nearest 5 minutes so the number does not look falsely exact. */
const round5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

export function estimateEta(items: EtaItem[], mode: "delivery" | "pickup", travelMinutes: number = DEFAULT_TRAVEL_MINUTES): Eta | null {
  const prep = longestPrep(items);
  if (prep === null) return null;
  const base = prep + (mode === "delivery" ? Math.max(0, travelMinutes) : 0);
  const low = round5(base);
  const high = low + SPREAD;
  return { low, high, label: `${low}–${high} min` };
}

/** Reads the travel allowance from the environment value; falls back to the default when it is missing or not a number. */
export function travelMinutesFrom(value: string | undefined): number {
  const n = Number(value);
  return value && Number.isFinite(n) && n >= 0 && n <= 120 ? n : DEFAULT_TRAVEL_MINUTES;
}
