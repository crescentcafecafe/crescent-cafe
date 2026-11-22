import { bpsToPercent, paiseToRupees, percentToBps, rupeesToPaise } from "@/lib/format";
import type { SettingMeta } from "@/lib/settings-meta";

/**
 * Turns a settings object returned by the backend into editable fields and back into a minimal PATCH body.
 * Only keys the person actually changed are sent, so read-only or computed keys are never echoed back.
 */
export type SettingKind = "boolean" | "text" | "number" | "money" | "percent" | "json" | "list";
export type SettingField = { key: string; label: string; kind: SettingKind; initial: string | boolean; help?: string; group?: string; order?: number };
export type Draft = Record<string, string | boolean>;

const HIDDEN = new Set(["id", "branch_id", "created_at", "updated_at"]);

function kindOf(key: string, value: unknown): SettingKind | null {
  if (HIDDEN.has(key) || key.endsWith("_at")) return null;
  if (typeof value === "boolean") return "boolean";
  const numberish = typeof value === "number" || value === null;
  if (numberish && key.endsWith("_paise")) return "money";
  if (numberish && key.endsWith("_bps")) return "percent";
  if (typeof value === "number") return "number";
  if (typeof value === "string") return "text";
  return "json";
}

function initialOf(kind: SettingKind, value: unknown): string | boolean {
  switch (kind) {
    case "list": return Array.isArray(value) ? value.join(", ") : "";
    case "boolean": return Boolean(value);
    case "money": return value === null ? "" : paiseToRupees(Number(value));
    case "percent": return value === null ? "" : bpsToPercent(Number(value));
    case "json": return JSON.stringify(value, null, 2);
    default: return String(value ?? "");
  }
}

export function labelFor(key: string) {
  const text = key.replace(/_(paise|bps)$/, "").replaceAll("_", " ");
  const unit = key.endsWith("_paise") ? " (₹)" : key.endsWith("_bps") ? " (%)" : "";
  return text.charAt(0).toUpperCase() + text.slice(1) + unit;
}

export function buildFields(values: Record<string, unknown> | null | undefined, meta?: Record<string, SettingMeta>): SettingField[] {
  return Object.entries(values ?? {}).flatMap(([key, value]) => {
    const m = meta?.[key];
    if (m?.hidden) return [];
    const kind = m?.list ? "list" : kindOf(key, value);
    return kind ? [{ key, label: m?.label ?? labelFor(key), kind, initial: initialOf(kind, value), help: m?.help, group: m?.group ?? (meta ? "advanced" : undefined), order: m?.order }] : [];
  }).sort((a, b) => (meta ? (a.order ?? 999) - (b.order ?? 999) : 0) || Number(a.kind === "json") - Number(b.kind === "json") || a.key.localeCompare(b.key));
}

/** How many fields differ from what the server has. Drives the "unsaved changes" bar. */
export function countChanges(fields: SettingField[], draft: Draft): number {
  return fields.filter((f) => (draft[f.key] ?? f.initial) !== f.initial).length;
}

export function buildPatch(fields: SettingField[], draft: Draft): { patch: Record<string, unknown>; errors: Record<string, string> } {
  const patch: Record<string, unknown> = {}; const errors: Record<string, string> = {};
  for (const f of fields) {
    const value = draft[f.key] ?? f.initial;
    if (value === f.initial) continue;
    const text = String(value).trim();
    switch (f.kind) {
      case "boolean": patch[f.key] = Boolean(value); break;
      case "text": patch[f.key] = String(value); break;
      case "list": patch[f.key] = text.split(",").map((x) => x.trim()).filter(Boolean); break;
      case "number": {
        const n = Number(text);
        if (!text || !Number.isFinite(n)) errors[f.key] = "Enter a number."; else patch[f.key] = n;
        break;
      }
      case "money": {
        if (!text) { patch[f.key] = null; break; }
        const paise = rupeesToPaise(text);
        if (paise === null) errors[f.key] = "Enter a valid amount in rupees."; else patch[f.key] = paise;
        break;
      }
      case "percent": {
        if (!text) { patch[f.key] = null; break; }
        const bps = percentToBps(text);
        if (bps === null) errors[f.key] = "Enter a percentage from 0 to 100."; else patch[f.key] = bps;
        break;
      }
      case "json":
        try { patch[f.key] = JSON.parse(text); } catch { errors[f.key] = "This is not valid JSON."; }
        break;
    }
  }
  return { patch, errors };
}
