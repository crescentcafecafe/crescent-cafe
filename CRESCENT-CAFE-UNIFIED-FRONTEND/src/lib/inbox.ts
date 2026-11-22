/** Notification centre: shapes returned by /notifications/inbox and the small pure helpers the screens use. */
export type InboxRole = "customer" | "admin" | "rider";
export type InboxCategory = "orders" | "payments" | "delivery" | "messages" | "system";
export type InboxFilter = "all" | "unread" | InboxCategory;

export interface InboxItem {
  id: number; type: string; category: InboxCategory; title: string | null; body: string | null; created_at: string; read: boolean;
  data: { order_id?: string; order_number?: string; conversation_id?: string; assignment_id?: string; status?: string };
}
export interface InboxPage { items: InboxItem[]; next_before_id: number | null }
export interface UnreadCounts { unread: number; by_category: Record<InboxCategory, number> }

export const FILTERS: Array<{ id: InboxFilter; label: string }> = [
  { id: "all", label: "All" }, { id: "unread", label: "Unread" }, { id: "orders", label: "Orders" }, { id: "payments", label: "Payments" },
  { id: "delivery", label: "Delivery" }, { id: "messages", label: "Messages" }, { id: "system", label: "System alerts" },
];

/** Filters that make sense for each person (a customer has no rider deliveries, a rider has no customer payments). */
export function filtersFor(role: InboxRole) {
  const hide: Record<InboxRole, InboxFilter[]> = { customer: [], admin: [], rider: ["orders", "payments"] };
  return FILTERS.filter((f) => !hide[role].includes(f.id));
}

/** Where tapping a notification goes. Mirrors DeepLink.kt in the Android app. */
export function inboxLink(role: InboxRole, item: Pick<InboxItem, "type" | "data">): string {
  const t = item.type, d = item.data || {};
  if (role === "admin") {
    if (t === "chat.message") return "/admin/chat";
    if (t.startsWith("payment.") || t.startsWith("refund.")) return "/admin/payments";
    if (t.startsWith("assignment.") || t.startsWith("delivery.")) return "/admin/riders";
    if (t.startsWith("cash.")) return "/admin/cash";
    if (t === "promotion") return "/admin/notifications";
    return "/admin/orders";
  }
  if (role === "rider") {
    if (t === "chat.message") return "/rider/chat";
    if ((t === "assignment.offered" || t === "assignment.reminder") && d.assignment_id) return `/rider/assignments?offer=${d.assignment_id}`;
    return "/rider/assignments";
  }
  if (t === "chat.message") return "/support";
  if (t === "promotion") return "/offers";
  return d.order_id ? `/orders/${d.order_id}` : "/orders";
}

export function timeAgo(iso: string, now: number = Date.now()): string {
  const ms = now - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "";
  const m = Math.floor(ms / 60000);
  if (m < 1) return "Just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} hr ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "Yesterday" : d < 7 ? `${d} days ago` : new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export const INBOX_CHANGED = "cc:inbox-changed";
export function notifyInboxChanged() { if (typeof window !== "undefined") window.dispatchEvent(new Event(INBOX_CHANGED)); }

/** The only query the rider offer screen accepts, e.g. ?offer=<id>&do=accept. Anything else is ignored. */
export function parseOfferQuery(search: string): { id: string; action: "accept" | "reject" | null } | null {
  const q = new URLSearchParams(search);
  const id = q.get("offer") || "";
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) return null;
  const a = q.get("do");
  return { id, action: a === "accept" || a === "reject" ? a : null };
}
