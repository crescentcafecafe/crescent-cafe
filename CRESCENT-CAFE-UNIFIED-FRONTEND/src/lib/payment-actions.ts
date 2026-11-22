/** What an admin can do with a payment, in plain words. Pure so the rules are testable. */
export type PayLike = { id: string; order_id: string; order_number?: string; method?: string; gateway?: string | null; amount_paise: number; status: string; refunded_paise?: number };
export type RefundLike = { id: string; payment_id: string; order_id?: string | null };

export type StatusGroup = "paid" | "waiting" | "refunded" | "failed";
export const GROUPS: Array<{ id: "all" | StatusGroup; label: string }> = [{ id: "all", label: "All" }, { id: "paid", label: "Paid" }, { id: "waiting", label: "Waiting" }, { id: "refunded", label: "Refunded" }, { id: "failed", label: "Failed" }];

export function statusGroup(status: string): StatusGroup {
  const s = status.toLowerCase();
  if (s === "paid" || s === "partially_refunded") return "paid";
  if (s === "refunded") return "refunded";
  if (s === "failed" || s === "cancelled" || s === "expired") return "failed";
  return "waiting";
}

export const refundable = (p: Pick<PayLike, "amount_paise" | "refunded_paise">) => Math.max(0, p.amount_paise - (p.refunded_paise ?? 0));

/** Why Refund is not available, or "" when it is. Shown under the button instead of silently disabling it. */
export function refundBlockedReason(p: PayLike): string {
  if (!["paid", "partially_refunded"].includes(p.status.toLowerCase())) return p.status.toLowerCase() === "refunded" ? "Already refunded in full." : "Only paid orders can be refunded.";
  return refundable(p) > 0 ? "" : "Already refunded in full.";
}

export type PrimaryAction = { kind: "refund" | "check" | "none"; label: string; note: string };

/** The one main button on a payment card. Everything else goes under "More". */
export function primaryAction(p: PayLike): PrimaryAction {
  const group = statusGroup(p.status);
  if (group === "paid") { const why = refundBlockedReason(p); return why ? { kind: "none", label: "", note: why } : { kind: "refund", label: "Refund", note: "" }; }
  if (group === "waiting" && p.gateway) return { kind: "check", label: "Check status", note: "" };
  return { kind: "none", label: "", note: group === "waiting" ? "Waiting for the customer to pay." : "" };
}

/** Extra actions for the More sheet. */
export function moreActions(p: PayLike): Array<{ id: "check" | "reverse-cash"; label: string; danger?: boolean }> {
  const out: Array<{ id: "check" | "reverse-cash"; label: string; danger?: boolean }> = [];
  if (p.gateway && statusGroup(p.status) !== "waiting") out.push({ id: "check", label: "Check with the payment provider" });
  if (p.method === "cash" && p.status.toLowerCase() === "paid") out.push({ id: "reverse-cash", label: "Reverse cash payment", danger: true });
  return out;
}

/** payment id -> order number, so refund rows show a real order number and not a piece of an id. */
export function orderNumberByPayment(payments: PayLike[]): Map<string, string> {
  return new Map(payments.filter((p) => p.order_number).map((p) => [p.id, p.order_number as string]));
}
export function refundOrderLabel(r: RefundLike, map: Map<string, string>): { label: string; fallback: boolean } {
  const n = map.get(r.payment_id);
  if (n) return { label: n, fallback: false };
  return { label: r.order_id ? `Order ${r.order_id.slice(0, 8)}` : "Order", fallback: true };
}
