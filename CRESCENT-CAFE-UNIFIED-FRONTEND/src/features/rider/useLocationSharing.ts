"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { useDialogs } from "@/lib/dialogs";
import { getBestPosition } from "@/lib/geo";
import type { Assignment } from "@/lib/models";

const ENDED = ["delivered", "completed", "cancelled", "rejected"];
export const canShareLocation = (a: Assignment) => ["accepted", "picked_up"].includes(a.status) && !ENDED.includes(a.order?.status ?? "");

/** Best available fix (not a cached or rough one) before sharing starts. */
const currentPosition = () => getBestPosition({ targetAccuracyM: 30, maxWaitMs: 10_000 });

/** Live location sharing for one delivery at a time. Only runs while that delivery is active and the rider has agreed. */
export function useLocationSharing(assignments: Assignment[]) {
  const dialogs = useDialogs();
  const [trackingId, setTrackingId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [intervalSeconds, setIntervalSeconds] = useState(10);

  const active = useMemo(() => (trackingId && assignments.some((a) => a.assignment_id === trackingId && canShareLocation(a)) ? trackingId : null), [trackingId, assignments]);
  const notice = trackingId && !active ? "Location sharing stopped because this delivery is no longer active." : message;

  const toggle = useCallback(async (assignmentId: string) => {
    if (!("geolocation" in navigator)) { setMessage("Location is not supported by this browser."); return; }
    if (active === assignmentId) { setTrackingId(null); setMessage("Location sharing stopped."); return; }
    const ok = await dialogs.confirm({ title: "Share your live location?", message: "Crescent Cafe sees your location only while this delivery is active. You can stop at any time.", confirmLabel: "Share location" });
    if (!ok) return;
    try {
      const pos = await currentPosition();
      await api("/tracking/location", { method: "POST", body: JSON.stringify({ assignment_id: assignmentId, latitude: pos.latitude, longitude: pos.longitude, accuracy_m: pos.accuracy_m }) });
      try { const s = await api<Record<string, unknown>>("/settings/public"); setIntervalSeconds(Math.max(5, Number(s.rider_location_update_interval_seconds) || 10)); } catch { setIntervalSeconds(10); }
      setTrackingId(assignmentId);
      setMessage("Location sharing is on for this delivery. It stops when you stop sharing or the delivery ends.");
    } catch (e) { setMessage(messageOf(e)); }
  }, [active, dialogs]);

  useEffect(() => {
    if (!active) return;
    let lastSent = Date.now();
    const watchId = navigator.geolocation.watchPosition((pos) => {
      const now = Date.now();
      if (now - lastSent < intervalSeconds * 1000) return;
      lastSent = now;
      void api("/tracking/location", { method: "POST", body: JSON.stringify({ assignment_id: active, latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy_m: pos.coords.accuracy, recorded_at: new Date(now).toISOString() }) }).catch((e) => setMessage(messageOf(e)));
    }, (e) => setMessage(e.code === 1 ? "Location permission is blocked. Allow location for this site to keep sharing." : e.message), { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 });
    return () => navigator.geolocation.clearWatch(watchId);
  }, [active, intervalSeconds]);

  return { active, notice, toggle };
}
