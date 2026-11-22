"use client";
import { useEffect } from "react";
import { useApi } from "@/lib/use-api";
import { INBOX_CHANGED, type UnreadCounts } from "@/lib/inbox";
import type { Conversation } from "@/lib/models";

/** Unread notifications for the signed-in person. Refreshes on realtime events, after marking, and every minute while visible. */
export function useUnreadCount(enabled: boolean): UnreadCounts | null {
  const q = useApi<UnreadCounts>(enabled ? "/notifications/inbox/unread-count" : null, { live: true });
  const { reload } = q;
  useEffect(() => {
    if (!enabled) return;
    const again = () => reload();
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") reload(); }, 60000);
    window.addEventListener(INBOX_CHANGED, again);
    return () => { window.clearInterval(timer); window.removeEventListener(INBOX_CHANGED, again); };
  }, [enabled, reload]);
  return enabled ? q.data : null;
}

/** Total unread chat messages across all conversations (for the Chat tab badge). */
export function useChatUnread(enabled: boolean): number {
  const q = useApi<Conversation[]>(enabled ? "/chat/conversations?limit=60" : null, { live: true });
  return enabled ? (q.data ?? []).reduce((sum, c) => sum + (c.unread_count || 0), 0) : 0;
}
