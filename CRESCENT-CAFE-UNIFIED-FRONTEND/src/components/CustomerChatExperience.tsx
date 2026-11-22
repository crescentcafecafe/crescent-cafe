"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, MessageCircle, Plus, Send } from "lucide-react";
import { api, formatDate, messageOf } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type Conversation = { id: string; kind: string; subject?: string | null; status: string; last_message_at?: string | null; unread_count?: number };
type ChatMessage = { id: number; body: string; sender_role: string; created_at: string };

export function CustomerChatExperience() {
  const auth = useAuth();
  const cafePhone = (process.env.NEXT_PUBLIC_CAFE_WHATSAPP || "").replace(/\D/g, "");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadConversations = useCallback(async () => {
    const items = await api<Conversation[]>("/chat/conversations?limit=60");
    setConversations(items);
    if (selected) {
      const refreshed = items.find((item) => item.id === selected.id);
      if (refreshed) setSelected(refreshed);
    } else if (items.length) setSelected(items[0]);
  }, [selected]);

  const loadMessages = useCallback(async (conversationId: string) => {
    const result = await api<{ items: ChatMessage[] }>(`/chat/conversations/${conversationId}/messages?limit=80`);
    setMessages(result.items || []);
    await api(`/chat/conversations/${conversationId}/read`, { method: "POST", body: JSON.stringify({}) }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!auth.ready || auth.role !== "customer") return;
    let active = true;
    setError("");
    api<Conversation[]>("/chat/conversations?limit=60").then((items) => {
      if (!active) return;
      setConversations(items);
      setSelected((current) => current ? items.find((x) => x.id === current.id) || current : items[0] || null);
    }).catch((e) => setError(messageOf(e)));
    return () => { active = false; };
  }, [auth.ready, auth.role]);

  useEffect(() => {
    if (!selected?.id) { setMessages([]); return; }
    let active = true;
    loadMessages(selected.id).catch((e) => { if (active) setError(messageOf(e)); });
    const refreshOnEvent = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      if (detail?.type === "chat.message" && detail?.data?.conversation_id === selected.id) {
        void loadMessages(selected.id).catch((e) => setError(messageOf(e)));
      }
    };
    window.addEventListener("crescent:event", refreshOnEvent);
    return () => { active = false; window.removeEventListener("crescent:event", refreshOnEvent); };
  }, [selected?.id, loadMessages]);

  const createConversation = async () => {
    setBusy(true); setError(""); setSuccess("");
    try {
      const created = await api<Conversation>("/chat/conversations", { method: "POST", body: JSON.stringify({ subject: "Customer support" }) });
      setSelected(created);
      await loadConversations();
      setSuccess("Support conversation opened.");
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  };

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selected || !draft.trim()) return;
    setBusy(true); setError("");
    const body = draft.trim();
    setDraft("");
    try {
      await api(`/chat/conversations/${selected.id}/messages`, { method: "POST", body: JSON.stringify({ body }) });
      await loadMessages(selected.id);
      await loadConversations();
    } catch (e) { setDraft(body); setError(messageOf(e)); }
    finally { setBusy(false); }
  };

  if (!auth.ready) return <main className="container"><div className="empty-state">Loading account…</div></main>;
  if (auth.role !== "customer") return <main className="container" style={{ maxWidth: 620, paddingTop: 28 }}><div className="panel"><h1>Customer support</h1><p>Sign in to open a support conversation with Crescent Cafe.</p><Link className="gold-button" href="/login">Customer sign in</Link></div></main>;

  return <main className="container" style={{ paddingTop: 18, paddingBottom: 40 }}>
    <Link href="/" className="text-link"><ArrowLeft size={16}/> Back to cafe</Link>
    <div className="page-heading"><div><h1>Customer Support</h1><p>Message the Crescent Cafe team about an order or your visit.</p></div><div className="action-row">{cafePhone.length >= 8 && <><a className="outline-button" href={`tel:+${cafePhone}`}><MessageCircle size={15}/> Call cafe</a><a className="outline-button" href={`https://wa.me/${cafePhone}`} target="_blank" rel="noreferrer"><MessageCircle size={15}/> WhatsApp cafe</a></>}<button className="gold-button" onClick={() => void createConversation()} disabled={busy}><Plus size={17}/> New conversation</button></div></div>
    {error && <div className="error-box" style={{ marginBottom: 12 }}>{error}</div>}
    {success && <div className="success-box" style={{ marginBottom: 12 }}>{success}</div>}
    <div className="chat-layout">
      <aside className="panel chat-conversations"><h2 style={{ marginTop: 0 }}>Your conversations</h2>{conversations.length ? conversations.map((conversation) => <button key={conversation.id} className={`chat-conversation ${selected?.id === conversation.id ? "selected" : ""}`} onClick={() => setSelected(conversation)}><b>{conversation.subject || "Cafe support"}</b><small>{conversation.status} · {formatDate(conversation.last_message_at || "")}</small>{Boolean(conversation.unread_count) && <span className="status-pill">{conversation.unread_count} new</span>}</button>) : <div className="empty-state">No support messages yet. Start a conversation with the cafe team.</div>}</aside>
      <section className="panel chat-thread"><div className="portal-card-title"><h2>{selected?.subject || "Your support chat"}</h2><span className="status-pill">{selected?.status || "Not started"}</span></div>
        {selected ? <><div className="chat-message-list">{messages.length ? messages.map((message) => <div key={message.id} className={`chat-bubble ${message.sender_role === "customer" ? "mine" : "theirs"}`}><p>{message.body}</p><small>{message.sender_role === "customer" ? "You" : "Crescent Cafe"} · {formatDate(message.created_at)}</small></div>) : <div className="empty-state">Send a message to begin.</div>}</div><form className="chat-compose" onSubmit={send}><input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder="Type your message…" aria-label="Message"/><button className="gold-button" disabled={busy || !draft.trim()}><Send size={16}/> Send</button></form><small className="muted">Sign in to chat with the cafe.</small></> : <div className="empty-state"><MessageCircle size={32}/><strong>No conversation selected</strong>Start a new conversation to contact the team.</div>}
      </section>
    </div>
  </main>;
}
