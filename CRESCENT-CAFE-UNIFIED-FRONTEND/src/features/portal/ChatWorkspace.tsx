"use client";
import { useEffect, useRef, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { useDialogs } from "@/lib/dialogs";
import { formatDate } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { EmptyState, Feedback, Panel, StatusPill } from "@/components/ui/ui";
import type { AdminRider, ChatMessage, Conversation, CustomerRow, Paginated } from "@/lib/models";
import type { Role } from "@/lib/types";

export function ChatWorkspace({ role }: { role: Role }) {
  const conversations = useApi<Conversation[]>(`/chat/conversations?limit=${role === "admin" ? 80 : 60}`, { live: true });
  const [chosenId, setChosenId] = useState<string | null>(null);
  const list = conversations.data ?? [];
  const selected = list.find((c) => c.id === chosenId) ?? list[0] ?? null;
  const messages = useApi<Paginated<ChatMessage>>(selected ? `/chat/conversations/${selected.id}/messages?limit=70` : null, { live: true });
  const [text, setText] = useState("");
  const act = useAction(() => { messages.reload(); conversations.reload(); });
  const dialogs = useDialogs();
  const items = messages.data?.items ?? [];
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [items.length]);
  useEffect(() => {
    if (!selected || !messages.data) return;
    void api(`/chat/conversations/${selected.id}/read`, { method: "POST", body: JSON.stringify({}) }).catch(() => undefined);
  }, [selected, messages.data]);

  const send = async () => {
    const body = text.trim();
    if (!body || !selected) return;
    const ok = await act.run(() => api(`/chat/conversations/${selected.id}/messages`, { method: "POST", body: JSON.stringify({ body }) }));
    if (ok) setText("");
  };

  const startChat = async () => {
    try {
      const kind = await dialogs.form({ title: "Start a conversation", submitLabel: "Next", fields: [{ name: "who", label: "Message a", type: "select", required: true, options: [{ value: "rider", label: "Delivery rider" }, { value: "customer", label: "Customer" }] }] });
      if (!kind) return;
      let body: Record<string, string> | null = null;
      if (kind.who === "rider") {
        const riders = await api<AdminRider[]>("/admin/riders");
        if (!riders.length) { act.setError("There are no riders to message yet."); return; }
        const v = await dialogs.form({ title: "Choose a rider", submitLabel: "Start chat", fields: [{ name: "id", label: "Rider", type: "select", required: true, options: riders.map((r) => ({ value: r.id, label: `${r.name} (${r.phone})` })) }] });
        if (v) body = { rider_id: v.id };
      } else {
        const q = await dialogs.form({ title: "Find the customer", submitLabel: "Search", fields: [{ name: "q", label: "Name, e-mail or phone", required: true, maxLength: 80 }] });
        if (!q) return;
        const found = await api<Paginated<CustomerRow>>(`/admin/customers?limit=15&q=${encodeURIComponent(q.q.trim())}`);
        if (!found.items.length) { act.setError("No customer matches that search."); return; }
        const v = await dialogs.form({ title: "Choose a customer", submitLabel: "Start chat", fields: [{ name: "id", label: "Customer", type: "select", required: true, options: found.items.map((c) => ({ value: c.id, label: `${c.name} · ${c.phone || c.email || "no contact"}` })) }] });
        if (v) body = { customer_id: v.id };
      }
      if (!body) return;
      const made = await api<Conversation>("/chat/conversations/admin", { method: "POST", body: JSON.stringify(body) });
      conversations.reload(); setChosenId(made.id);
    } catch (e) { act.setError(messageOf(e)); }
  };
  const messageAdmin = async () => {
    try {
      const made = await api<Conversation>("/chat/conversations", { method: "POST", body: JSON.stringify({ subject: "Message from rider" }) });
      conversations.reload(); setChosenId(made.id);
    } catch (e) { act.setError(messageOf(e)); }
  };
  const closeChat = async () => {
    if (!selected) return;
    const ok = await dialogs.confirm({ title: "Close this conversation?", message: "Nobody can send new messages after it is closed.", confirmLabel: "Close conversation", danger: true });
    if (ok) await act.run(() => api(`/chat/conversations/${selected.id}/close`, { method: "POST", body: JSON.stringify({}) }), "Conversation closed.");
  };
  const closed = selected?.status === "closed";

  return (
    <div className="chat-grid">
      <Panel title="Conversations" actions={role === "admin" ? <button className="small-button primary" onClick={() => void startChat()}>+ New chat</button> : role === "rider" ? <button className="small-button primary" disabled={act.busy} onClick={() => void messageAdmin()}>Message admin</button> : undefined}>
        {list.length ? <div className="chat-list" role="listbox" aria-label="Conversations">{list.map((c) => (
          <button key={c.id} role="option" aria-selected={selected?.id === c.id} className={`outline-button chat-item ${selected?.id === c.id ? "active" : ""}`} onClick={() => setChosenId(c.id)}>
            <b>{c.participant?.name ? `${c.participant.name} · ` : ""}{c.subject || `${c.kind ?? "Support"} conversation`}</b>{!!c.unread_count && <span className="chip-count" aria-label={`${c.unread_count} unread`}>{c.unread_count}</span>}<small className="muted block">{c.status} · {formatDate(c.last_message_at)}</small>
          </button>))}</div> : <EmptyState title="No conversations yet">{role === "rider" ? "Tap “Message admin” to start a chat with the cafe." : role === "admin" ? "Tap “+ New chat” to message a rider or customer." : undefined}</EmptyState>}
      </Panel>
      <Panel title={selected?.subject || (selected ? "Conversation" : "Select a conversation")} actions={selected ? <span className="action-row"><StatusPill value={selected.status} />{role === "admin" && !closed && <button className="small-button danger" disabled={act.busy} onClick={() => void closeChat()}>Close</button>}</span> : undefined}>
        <Feedback loading={conversations.loading || messages.loading} error={conversations.error || messages.error || act.error} success={act.success} />
        <div className="chat-log" ref={log} role="log" aria-live="polite" aria-label="Messages">
          {items.map((m) => <div key={m.id} className={`bubble ${m.sender_role === role ? "mine" : ""}`}><p>{m.body}</p><small className="muted">{m.sender_role} · {formatDate(m.created_at)}</small></div>)}
        </div>
        {selected && closed && <p className="muted">This conversation is closed.</p>}
        {selected && !closed && <div className="chat-compose-row">
          <label className="sr-only" htmlFor="chat-input">Message</label>
          <input id="chat-input" className="input" value={text} maxLength={1000} onChange={(e) => setText(e.target.value)} placeholder="Write a message…" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); } }} />
          <button className="gold-button" onClick={() => void send()} disabled={act.busy || !text.trim()}>Send</button>
        </div>}
      </Panel>
    </div>
  );
}
