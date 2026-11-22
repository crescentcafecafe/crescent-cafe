"use client";
import { useEffect } from "react";
import { api, wsUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";

type EventEnvelope = { id?: number | null; type?: string; topic?: string; ts?: string; title?: string; body?: string; data?: Record<string, unknown> };
const LAST_EVENT_KEY = "cc_last_notification_event_id";

export function RealtimeBridge() {
  const { token, role } = useAuth();
  useEffect(() => {
    if (!token || !role) return;
    let socket: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;
    let stopped = false;
    let attempts = 0;
    let latestId = Number(window.localStorage.getItem(LAST_EVENT_KEY) || 0);
    const recent = new Set<number>();

    const deliver = (event: EventEnvelope) => {
      if (typeof event.id === "number") {
        if (recent.has(event.id)) return;
        recent.add(event.id);
        if (event.id > latestId) {
          latestId = event.id;
          window.localStorage.setItem(LAST_EVENT_KEY, String(latestId));
        }
        if (recent.size > 400) recent.clear();
      }
      window.dispatchEvent(new CustomEvent("crescent:event", { detail: event }));
    };

    const catchUp = async () => {
      try {
        const result = await api<{ items: EventEnvelope[] }>(`/notifications/events?after_id=${latestId}&limit=200`, { retryAuth: true });
        for (const event of result.items || []) deliver(event);
      } catch {
        // The connected REST/WebSocket UI remains available; the next reconnect retries catch-up.
      }
    };

    const schedule = () => {
      if (stopped) return;
      attempts += 1;
      const delay = Math.min(30000, 800 * Math.pow(2, Math.min(attempts, 5))) + Math.floor(Math.random() * 300);
      retryTimer = setTimeout(connect, delay);
    };

    const connect = () => {
      if (stopped) return;
      try { socket = new WebSocket(wsUrl(token)); }
      catch { schedule(); return; }
      socket.onopen = () => {
        attempts = 0;
        if (role === "customer") socket?.send(JSON.stringify({ type: "subscribe", topic: "menu" }));
        void catchUp();
        pingTimer = setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: "ping" }));
        }, 30000);
        window.dispatchEvent(new CustomEvent("crescent:realtime", { detail: { state: "connected" } }));
      };
      socket.onmessage = (message) => {
        try {
          const event = JSON.parse(message.data) as EventEnvelope;
          if (event.type === "auth_expired") {
            window.dispatchEvent(new CustomEvent("crescent:realtime", { detail: { state: "auth-expired" } }));
            socket?.close(4401);
            return;
          }
          deliver(event);
        } catch { /* malformed or non-JSON frames are ignored */ }
      };
      socket.onclose = () => {
        if (pingTimer) clearInterval(pingTimer);
        pingTimer = null;
        window.dispatchEvent(new CustomEvent("crescent:realtime", { detail: { state: "disconnected" } }));
        schedule();
      };
      socket.onerror = () => socket?.close();
    };

    connect();
    return () => {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (pingTimer) clearInterval(pingTimer);
      socket?.close();
    };
  }, [token, role]);
  return null;
}
