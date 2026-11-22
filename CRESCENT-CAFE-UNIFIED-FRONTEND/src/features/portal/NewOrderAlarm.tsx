"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BellRing, Volume2, VolumeX } from "lucide-react";
import { api } from "@/lib/api";
import { audioUnlocked, playOrderSound, pruneMuted, ringingOrders, unlockAudio } from "@/lib/alarm";
import type { AdminOrder } from "@/lib/models";

type Pending = AdminOrder & { admin_alarm_acked_at?: string | null };

/**
 * Admin-only banner + sound for orders that wait for an accept/reject decision.
 * It rings until every waiting order is decided or silenced, and tells the server the alarm was seen (alarm/ack).
 */
export function NewOrderAlarm() {
  const [pending, setPending] = useState<Pending[]>([]);
  const [muted, setMuted] = useState<Set<string>>(() => new Set());
  const [soundReady, setSoundReady] = useState(false);
  const acked = useRef<Set<string>>(new Set());
  const ringing = ringingOrders(pending, muted);

  const refresh = useCallback(async () => {
    try {
      const rows = await api<Pending[]>("/admin/orders/pending");
      setPending(rows);
      setMuted((m) => pruneMuted(m, rows));
      for (const o of rows) {
        if (o.admin_alarm_acked_at || acked.current.has(o.id)) continue;
        acked.current.add(o.id);
        void api(`/admin/orders/${o.id}/alarm/ack`, { method: "POST" }).catch(() => acked.current.delete(o.id));
      }
    } catch { /* the next event or poll tries again */ }
  }, []);

  useEffect(() => {
    void refresh();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onEvent = () => { clearTimeout(timer); timer = setTimeout(() => void refresh(), 300); };
    window.addEventListener("crescent:event", onEvent);
    const poll = setInterval(() => void refresh(), 20_000); // safety net if the live connection drops
    return () => { clearTimeout(timer); clearInterval(poll); window.removeEventListener("crescent:event", onEvent); };
  }, [refresh]);

  // Any click or tap on the page is the browser's permission to play sound, so unlock quietly on the first one.
  useEffect(() => {
    const unlock = () => { void unlockAudio().then(setSoundReady); };
    if (audioUnlocked()) unlock();
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);

  useEffect(() => {
    if (!ringing.length) return;
    playOrderSound();
    const loop = setInterval(playOrderSound, 5200);
    const original = document.title;
    let flash = false;
    const title = setInterval(() => { flash = !flash; document.title = flash ? `(${ringing.length}) NEW ORDER` : original; }, 1000);
    return () => { clearInterval(loop); clearInterval(title); document.title = original; };
  }, [ringing.length]);

  if (!pending.length) return null;
  return (
    <div className={`alarm-banner ${ringing.length ? "ringing" : ""}`} role="alert" aria-live="assertive">
      <BellRing size={20} aria-hidden="true" />
      <b>{pending.length} order{pending.length === 1 ? "" : "s"} waiting for your decision</b>
      <span className="alarm-actions">
        {!soundReady && <button className="small-button primary" onClick={() => void unlockAudio().then(setSoundReady)}><Volume2 size={14} aria-hidden="true" /> Turn on alarm sound</button>}
        {soundReady && ringing.length > 0 && <button className="small-button" onClick={() => setMuted(new Set(pending.map((o) => o.id)))}><VolumeX size={14} aria-hidden="true" /> Silence</button>}
        <Link className="small-button primary" href="/admin/orders">Review orders</Link>
      </span>
    </div>
  );
}
