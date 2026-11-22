"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { moneyExact } from "@/lib/format";
import { useDialogs } from "@/lib/dialogs";
import { EmptyState, Notice, Panel, StatusPill } from "@/components/ui/ui";
import { CollectPayment } from "@/features/rider/CollectPayment";
import { canShareLocation, useLocationSharing } from "@/features/rider/useLocationSharing";
import { directionsLink, pinOf } from "@/lib/geo";
import { parseOfferQuery } from "@/lib/inbox";
import { riderNextStep } from "@/lib/order-status";
import type { Assignment } from "@/lib/models";

type Run = (fn: () => Promise<unknown>, message?: string) => Promise<boolean>;

export function DeliveryCards({ assignments, run, busy }: { assignments: Assignment[]; run: Run; busy: boolean }) {
  const dialogs = useDialogs();
  const [otp, setOtp] = useState<Record<string, string>>({});
  const paidDone = useCallback(() => { void run(() => Promise.resolve()); }, [run]);
  const location = useLocationSharing(assignments);
  const [focus, setFocus] = useState<string | null>(null);
  const handled = useRef(false);
  const post = (id: string, action: string, message: string, body?: unknown) =>
    run(() => api(`/deliveries/${id}/${action}`, { method: "POST", ...(body ? { body: JSON.stringify(body) } : {}) }), message);
  const reject = async (id: string) => {
    const v = await dialogs.form({ title: "Reject this delivery?", submitLabel: "Reject", danger: true, fields: [{ name: "reason", label: "Reason", type: "textarea", required: true, maxLength: 200 }] });
    if (v) await post(id, "reject", "Assignment rejected.", { reason: v.reason });
  };
  // Opened from an alert (?offer=<id>&do=accept|reject): highlight that offer and ask for one confirming tap.
  // The login token never lives in the Android app, so the alert can only open the website, not answer for the rider.
  useEffect(() => {
    if (handled.current) return;
    const want = parseOfferQuery(window.location.search);
    if (!want) { handled.current = true; return; }
    const hit = assignments.find((a) => a.assignment_id === want.id && a.status === "offered");
    if (!hit) { if (assignments.length) handled.current = true; return; }
    handled.current = true; setFocus(want.id);
    window.history.replaceState(null, "", window.location.pathname);
    document.getElementById(`offer-${want.id}`)?.scrollIntoView({ block: "center" });
    if (want.action === "accept") void dialogs.confirm({ title: "Accept this delivery?", message: `${hit.order?.order_number ?? "Order"}${hit.order?.customer_name ? " for " + hit.order.customer_name : ""}. The customer will be told you are on the way.`, confirmLabel: "Accept delivery" }).then((ok) => { if (ok) void post(want.id, "accept", "Delivery accepted."); });
    else if (want.action === "reject") void reject(want.id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assignments]);
  if (!assignments.length) return <EmptyState title="No active assignments">New delivery offers from the cafe will appear here.</EmptyState>;


  return (
    <div className="portal-list">
      {location.notice && <Notice>{location.notice}</Notice>}
      {assignments.map((a) => {
        const o = a.order ?? {}; const address = o.delivery_address ?? {};
        const addressText = [address.line1, address.line2, address.landmark, address.city, address.postal_code].filter(Boolean).join(", ");
        const pin = pinOf(address); const phone = o.customer_phone; const code = otp[a.assignment_id] ?? "";
        const next = riderNextStep(a.status, o.status);
        const atDoor = o.status === "out_for_delivery" && a.status === "picked_up";
        const cash = o.collect_cash_paise ?? 0;
        return (
          <Panel key={a.assignment_id} title={o.order_number || "Delivery"} actions={<StatusPill value={a.status || o.status || "assigned"} />}>
            <span id={`offer-${a.assignment_id}`} className={focus === a.assignment_id ? "offer-focus" : undefined} />
            <div className="next-step" role="status"><b>{next.label}</b>{next.hint && <span>{next.hint}</span>}</div>
            <div className="delivery-details">
              <b>{o.customer_name || "Customer"}</b>
              <span>{addressText || "No address given. Call the customer."}</span>
              {!pin && addressText && <small className="muted">No map pin. Confirm the address by phone.</small>}
              {cash > 0 ? <b className="collect-badge">Collect {moneyExact(cash)}</b> : o.payment_status === "paid" ? <b className="paid-badge">Already paid. Nothing to collect.</b> : null}
            </div>
            <div className="big-actions">
              {(pin || addressText) && <a className="small-button big" target="_blank" rel="noreferrer" href={pin ? directionsLink(pin) : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(addressText)}`}>Navigate</a>}
              {phone && <a className="small-button big" href={`tel:${phone}`}>Call</a>}
              {phone && <a className="small-button big" target="_blank" rel="noreferrer" href={`https://wa.me/${phone.replace(/\D/g, "")}`}>WhatsApp</a>}
            </div>
            {atDoor && <CollectPayment assignmentId={a.assignment_id} onPaid={paidDone} />}
            {a.status === "offered" && <div className="big-actions"><button className="small-button primary big" disabled={busy} onClick={() => void post(a.assignment_id, "accept", "Delivery accepted.")}>Accept</button><button className="small-button danger big" disabled={busy} onClick={() => void reject(a.assignment_id)}>Reject</button></div>}
            {a.status === "accepted" && <button className="small-button primary big wide" disabled={busy} onClick={() => void post(a.assignment_id, "picked-up", "Pickup confirmed.")}>I have the order</button>}
            {a.status === "picked_up" && o.status === "picked_up" && <button className="small-button primary big wide" disabled={busy} onClick={() => void post(a.assignment_id, "out-for-delivery", "Delivery started. The customer has been sent their code.")}>Start delivery</button>}
            {atDoor && <div className="otp-entry">
              <label htmlFor={`otp-${a.assignment_id}`}>Customer’s 6-digit code</label>
              <div className="action-row">
                <input id={`otp-${a.assignment_id}`} className="input otp-input" value={code} inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" onChange={(e) => setOtp((p) => ({ ...p, [a.assignment_id]: e.target.value.replace(/\D/g, "").slice(0, 6) }))} />
                <button className="small-button primary big" disabled={busy} onClick={() => { if (code.length !== 6) { void dialogs.confirm({ title: "Enter the full code", message: "Ask the customer for the 6-digit delivery code shown on their phone.", confirmLabel: "OK" }); return; } void post(a.assignment_id, "verify-otp", "Delivery completed.", { otp: code }); }}>Complete delivery</button>
              </div>
              <small className="muted">Ask for the code only when you hand over the food.</small>
            </div>}
            {canShareLocation(a) && <button className="text-link" onClick={() => void location.toggle(a.assignment_id)}>{location.active === a.assignment_id ? "Stop sharing my location" : "Share my live location with the customer"}</button>}
          </Panel>
        );
      })}
    </div>
  );
}
