"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck, CreditCard, Info, MessageSquare, ShoppingBag, Trash2, Truck } from "lucide-react";
import { api, messageOf } from "@/lib/api";
import { useDialogs } from "@/lib/dialogs";
import { filtersFor, inboxLink, notifyInboxChanged, timeAgo, type InboxCategory, type InboxFilter, type InboxItem, type InboxPage, type InboxRole } from "@/lib/inbox";
import { useAction } from "@/lib/use-action";
import { useApi } from "@/lib/use-api";
import { useUnreadCount } from "@/lib/use-badges";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, Feedback } from "@/components/ui/ui";
import { RowSkeleton } from "@/components/ui/Skeleton";

const PAGE = 30;
const ICON: Record<InboxCategory, React.ReactNode> = {
  orders: <ShoppingBag size={20} aria-hidden="true" />, payments: <CreditCard size={20} aria-hidden="true" />, delivery: <Truck size={20} aria-hidden="true" />,
  messages: <MessageSquare size={20} aria-hidden="true" />, system: <Info size={20} aria-hidden="true" />,
};
const EMPTY: Record<InboxFilter, string> = {
  all: "You have no notifications.", unread: "You are all caught up.", orders: "No order notifications.", payments: "No payment notifications.",
  delivery: "No delivery notifications.", messages: "No message notifications.", system: "No system alerts.",
};

/** In-app notification centre: filter, open the related order or chat, mark as read, mark all as read, clear. */
export function NotificationCenter({ role }: { role: InboxRole }) {
  const router = useRouter();
  const dialogs = useDialogs();
  const [filter, setFilter] = useState<InboxFilter>("all");
  const first = useApi<InboxPage>(`/notifications/inbox?category=${filter}&limit=${PAGE}`, { live: true });
  const counts = useUnreadCount(true);
  const [extra, setExtra] = useState<InboxItem[]>([]);
  const [cursor, setCursor] = useState<number | null | undefined>(undefined);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState("");
  const act = useAction(() => { first.reload(); notifyInboxChanged(); });

  useEffect(() => { setExtra([]); setCursor(undefined); setMoreError(""); }, [filter, first.data]);

  const items = [...(first.data?.items ?? []), ...extra];
  const nextCursor = cursor === undefined ? first.data?.next_before_id ?? null : cursor;

  const loadMore = async () => {
    if (nextCursor == null) return;
    setLoadingMore(true); setMoreError("");
    try {
      const page = await api<InboxPage>(`/notifications/inbox?category=${filter}&limit=${PAGE}&before_id=${nextCursor}`);
      setExtra((e) => [...e, ...page.items]); setCursor(page.next_before_id);
    } catch (e) { setMoreError(messageOf(e)); } finally { setLoadingMore(false); }
  };

  const post = (path: string, ids?: number[]) => api(path, { method: "POST", body: JSON.stringify(ids ? { ids } : {}) });
  const open = async (item: InboxItem) => {
    if (!item.read) { try { await post("/notifications/inbox/read", [item.id]); notifyInboxChanged(); } catch { /* opening still works */ } }
    router.push(inboxLink(role, item));
  };
  const clearAll = async () => {
    const ok = await dialogs.confirm({ title: "Clear all notifications?", message: "They will be removed from this list. Your orders and messages are not affected.", confirmLabel: "Clear all", danger: true });
    if (ok) await act.run(() => post("/notifications/inbox/clear-all"), "Notifications cleared.");
  };
  const unread = counts?.unread ?? 0;

  return <div className="notify-center">
    <div className="chip-bar notify-filters" role="tablist" aria-label="Filter notifications">
      {filtersFor(role).map((f) => {
        const n = f.id === "unread" ? unread : f.id === "all" ? 0 : counts?.by_category[f.id as InboxCategory] ?? 0;
        return <button key={f.id} role="tab" aria-selected={filter === f.id} className={`chip${filter === f.id ? " active" : ""}`} onClick={() => setFilter(f.id)}>{f.label}{n > 0 && <Badge n={n} />}</button>;
      })}
    </div>
    <div className="notify-toolbar">
      <button className="outline-button" disabled={act.busy || unread === 0} onClick={() => void act.run(() => post("/notifications/inbox/read-all"), "All marked as read.")}><CheckCheck size={16} aria-hidden="true" /> Mark all as read</button>
      <button className="outline-button" disabled={act.busy || items.length === 0} onClick={() => void clearAll()}><Trash2 size={16} aria-hidden="true" /> Clear all</button>
    </div>
    <Feedback error={first.error || act.error || moreError} success={act.success} />
    {first.loading && !first.data ? <RowSkeleton rows={4} /> : items.length === 0
      ? <EmptyState title={EMPTY[filter]}><Bell size={22} aria-hidden="true" /></EmptyState>
      : <ul className="notify-list">{items.map((item) => <li key={item.id} className={`notify-item${item.read ? "" : " unread"}`}>
        <button className="notify-main" onClick={() => void open(item)}>
          <span className={`notify-icon ${item.category}`}>{ICON[item.category]}</span>
          <span className="notify-text">
            <b>{item.title || "Update"}</b>
            {item.body && <span>{item.body}</span>}
            <small>{timeAgo(item.created_at)}{!item.read && <i className="notify-dot" aria-label="Unread" />}</small>
          </span>
        </button>
        <span className="notify-actions">
          {!item.read && <button className="icon-button" aria-label="Mark as read" disabled={act.busy} onClick={() => void act.run(() => post("/notifications/inbox/read", [item.id]))}><CheckCheck size={18} /></button>}
          <button className="icon-button" aria-label="Clear this notification" disabled={act.busy} onClick={() => void act.run(() => post("/notifications/inbox/clear", [item.id]))}><Trash2 size={18} /></button>
        </span>
      </li>)}</ul>}
    {nextCursor != null && <button className="outline-button" style={{ width: "100%" }} disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? "Loading…" : "Show older notifications"}</button>}
  </div>;
}
