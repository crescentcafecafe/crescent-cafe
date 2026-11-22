"use client";
import { api } from "@/lib/api";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { Feedback } from "@/components/ui/ui";
import { DeliveryCards } from "@/features/rider/DeliveryCards";
import type { Assignment, RiderProfile } from "@/lib/models";

export function RiderDashboard() {
  const profile = useApi<RiderProfile>("/riders/me", { live: true });
  const active = useApi<Assignment[]>("/deliveries/mine?active=true", { live: true });
  const act = useAction(() => { profile.reload(); active.reload(); });
  const p = profile.data; const list = active.data ?? [];
  return (
    <>
      <Feedback loading={profile.loading || active.loading} busy={act.busy} error={profile.error || active.error || act.error} success={act.success} />
      <section className={`duty-card ${p?.is_available ? "on" : ""}`}>
        <div><small>{list.length} active {list.length === 1 ? "delivery" : "deliveries"}</small><strong>{p ? (p.is_available ? "You are on duty" : "You are off duty") : "Loading…"}</strong><span>{p?.is_available ? "New deliveries will be offered to you." : "Go on duty to receive deliveries."}</span></div>
        <button className="gold-button" disabled={act.busy || !p} onClick={() => void act.run(() => api("/riders/me/availability", { method: "PATCH", body: JSON.stringify({ available: !p?.is_available }) }), "Availability updated.")}>{p?.is_available ? "Go off duty" : "Go on duty"}</button>
      </section>
      <h2 className="section-gap">Your deliveries</h2>
      <DeliveryCards assignments={list} run={act.run} busy={act.busy} />
    </>
  );
}
