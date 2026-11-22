"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BellRing, Volume2, VolumeX } from "lucide-react";
import { api } from "@/lib/api";
import { audioUnlocked, playOrderSound, pruneMuted, ringingOrders, unlockAudio } from "@/lib/alarm";
import type { Assignment } from "@/lib/models";

type Offer = { id: string; number: string };

/**
 * Rider-only banner + sound while a delivery offer waits for Accept or Reject.
 * It rings until the offer is answered or silenced, and re-checks on every live event and every 15 seconds.
 */
export function RiderOfferAlarm() {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [muted, setMuted] = useState<Set<string>>(() => new Set());
  const [soundReady, setSoundReady] = useState(false);
  const ringing = ringingOrders(offers, muted);

  const refresh = useCallback(async () => {
    try {
      const rows = await api<Assignment[]>("/deliveries/mine?active=true");
      const next = rows.filter((a) => a.status === "offered").map((a) => ({ id: a.assignment_id, number: a.order?.order_number ?? "" }));
      setOffers(next);
      setMuted((m) => pruneMuted(m, next));
    } catch { /* the next event or poll tries again */ }
  }, []);

  useEffect(() => {
    void refresh();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onEvent = () => { clearTimeout(timer); timer = setTimeout(() => void refresh(), 300); };
    window.addEventListener("crescent:event", onEvent);
    const poll = setInterval(() => void refresh(), 15_000);
    return () => { clearTimeout(timer); clearInterval(poll); window.removeEventListener("crescent:event", onEvent); };
  }, [refresh]);

  // Any tap on the page is the browser's permission to play sound, so unlock quietly on the first one.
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
    const title = setInterval(() => { flash = !flash; document.title = flash ? `(${ringing.length}) NEW DELIVERY` : original; }, 1000);
    return () => { clearInterval(loop); clearInterval(title); document.title = original; };
  }, [ringing.length]);

  if (!offers.length) return null;
  return (
    <div className={`alarm-banner ${ringing.length ? "ringing" : ""}`} role="alert" aria-live="assertive">
      <BellRing size={20} aria-hidden="true" />
      <b>{offers.length} new deliver{offers.length === 1 ? "y" : "ies"} waiting for your answer{offers[0]?.number ? ` - ${offers[0].number}` : ""}</b>
      <span className="alarm-actions">
        {!soundReady && <button className="small-button primary" onClick={() => void unlockAudio().then(setSoundReady)}><Volume2 size={14} aria-hidden="true" /> Turn on alarm sound</button>}
        {soundReady && ringing.length > 0 && <button className="small-button" onClick={() => setMuted(new Set(offers.map((o) => o.id)))}><VolumeX size={14} aria-hidden="true" /> Silence</button>}
        <Link className="small-button primary" href="/rider/assignments">Open deliveries</Link>
      </span>
    </div>
  );
}