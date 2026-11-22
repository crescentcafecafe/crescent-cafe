/** Date ranges and small calculations for the Reports screen. Pure, so they can be tested. */
import { daysBetween, isoDate } from "@/lib/format";

export type Preset = "today" | "yesterday" | "7d" | "30d" | "month" | "custom";
export type Range = { start: string; end: string };

export const PRESETS: Array<{ id: Preset; label: string }> = [
  { id: "today", label: "Today" }, { id: "yesterday", label: "Yesterday" }, { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" }, { id: "month", label: "This month" }, { id: "custom", label: "Custom" },
];

/** Range for a preset, counted back from `from` (today by default). "custom" has no range of its own. */
export function presetRange(id: Exclude<Preset, "custom">, from: Date = new Date()): Range {
  switch (id) {
    case "today": return { start: isoDate(0, from), end: isoDate(0, from) };
    case "yesterday": return { start: isoDate(-1, from), end: isoDate(-1, from) };
    case "7d": return { start: isoDate(-6, from), end: isoDate(0, from) };
    case "30d": return { start: isoDate(-29, from), end: isoDate(0, from) };
    case "month": return { start: isoDate(-(from.getDate() - 1), from), end: isoDate(0, from) };
  }
}

/** The period of the same length that ends the day before `range` starts. */
export function previousRange(range: Range): Range {
  const length = daysBetween(range.start, range.end) + 1;
  const start = new Date(`${range.start}T00:00:00`);
  return { start: isoDate(-length, start), end: isoDate(-1, start) };
}

/** Whole days are fine for a week, but a long range reads better by month. */
export function granularityFor(range: Range): "day" | "month" {
  return daysBetween(range.start, range.end) > 62 ? "month" : "day";
}

/** Average order value in paise, or null when there were no completed orders. */
export function averageOrderValue(netSalesPaise: number, ordersCompleted: number): number | null {
  return ordersCompleted > 0 ? Math.round(netSalesPaise / ordersCompleted) : null;
}

/** Change against the previous period in whole percent. Null when there is nothing to compare with. */
export function trendPercent(current: number, previous: number): number | null {
  if (!(previous > 0)) return null;
  return Math.round(((current - previous) / previous) * 100);
}
