"use client";
import { useCallback, useEffect, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { moneyExact, paiseToRupees, rupeesToPaise } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { Notice } from "@/components/ui/ui";
import type { CollectCashResult, CollectQr, CollectStatus } from "@/lib/models";

const POLL_MS = 4000;

/**
 * Rider collects payment at the door. Money is never "confirmed" here: cash is recorded by the server,
 * and a UPI QR is confirmed only when the gateway tells the server it was paid. This panel just asks the server what is true.
 */
export function CollectPayment({ assignmentId, onPaid }: { assignmentId: string; onPaid: () => void }) {
  const status = useApi<CollectStatus>(`/deliveries/${assignmentId}/collect/status`, { live: true });
  const [qr, setQr] = useState<CollectQr | null>(null);
  const [cashInput, setCashInput] = useState("");
  const [cashResult, setCashResult] = useState<CollectCashResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const s = status.data;
  const paid = s ? s.payment_status === "paid" || s.payment_status === "partially_refunded" : false;
  const openQr = s?.qr ?? qr;
  const reload = status.reload;

  // While a QR is on screen, ask the server every few seconds (the server in turn asks the gateway).
  useEffect(() => {
    if (paid || !openQr) return;
    const timer = setInterval(reload, POLL_MS);
    return () => clearInterval(timer);
  }, [paid, openQr, reload]);
  useEffect(() => { if (paid) onPaid(); }, [paid, onPaid]);

  const guarded = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }, []);

  if (!s) return status.error ? <div className="error-box" role="alert">{status.error}</div> : <p className="muted">Checking payment status…</p>;

  if (paid) {
    return (
      <div className="success-box" role="status">
        <b>Payment received.</b>{" "}
        {cashResult && cashResult.change_due_paise ? <>Give the customer <b>{moneyExact(cashResult.change_due_paise)}</b> change. </> : null}
        Now enter the customer’s code to finish.
      </div>
    );
  }

  const due = s.amount_due_paise;
  const isCash = s.payment_method === "cash";
  const tendered = rupeesToPaise(cashInput);
  const recordCash = () => guarded(async () => {
    if (tendered === null || tendered <= 0) throw new Error("Enter the amount the customer handed over, in rupees.");
    if (tendered < due) throw new Error(`The customer must hand over at least ${moneyExact(due)}.`);
    const result = await api<CollectCashResult>(`/deliveries/${assignmentId}/collect/cash`, { method: "POST", body: JSON.stringify({ amount_received_paise: tendered }) });
    setCashResult(result); reload();
  });
  const showQr = () => guarded(async () => { setQr(await api<CollectQr>(`/deliveries/${assignmentId}/collect/upi-qr`, { method: "POST" })); reload(); });

  return (
    <div className="portal-list" aria-label="Collect payment">
      <div className="notice"><b>Amount due: {moneyExact(due)}</b><br /><span style={{ fontSize: 13 }}>Collect the payment first, then enter the customer’s code.</span></div>
      {error && <div className="error-box" role="alert">{error}</div>}

      {isCash && (
        <div className="field">
          <label htmlFor={`cash-${assignmentId}`}>Cash received from customer (₹)</label>
          <div className="action-row">
            <input id={`cash-${assignmentId}`} className="input" inputMode="decimal" value={cashInput} placeholder={paiseToRupees(due)} onChange={(e) => setCashInput(e.target.value)} />
            <button className="small-button primary" disabled={busy || !cashInput} onClick={() => void recordCash()}>{busy ? "Saving…" : "Record cash"}</button>
            <button className="small-button" disabled={busy} onClick={() => setCashInput(paiseToRupees(due))}>Exact amount</button>
          </div>
          {tendered !== null && tendered > due && <small className="muted">Change to give back: {moneyExact(tendered - due)}</small>}
        </div>
      )}

      {openQr ? (
        <div className="notice" style={{ textAlign: "center" }}>
          <b>Ask the customer to scan with any UPI app</b>
          {openQr.qr_image_url
            // The QR is a short-lived gateway image, so it is shown as-is and not run through the image optimiser.
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={openQr.qr_image_url} alt={`UPI QR code for ${moneyExact(openQr.amount_paise)}`} width={220} height={220} style={{ display: "block", margin: "10px auto", maxWidth: "100%", height: "auto" }} />
            : <p className="muted">The QR image is not available. Tap “Refresh QR”.</p>}
          <p style={{ margin: 0, fontSize: 13 }}>{moneyExact(openQr.amount_paise)} · waiting for payment…</p>
          <p className="muted" style={{ fontSize: 13 }}>This turns green when the payment arrives.{openQr.expires_at ? ` Expires ${new Date(openQr.expires_at).toLocaleTimeString("en-IN", { timeStyle: "short" })}.` : ""}</p>
          <button className="small-button" disabled={busy} onClick={() => void showQr()}>Refresh QR</button>
        </div>
      ) : (
        <button className="small-button" disabled={busy} onClick={() => void showQr()}>{isCash ? "Customer wants to pay by UPI instead" : "Show UPI payment QR"}</button>
      )}
      {!isCash && !openQr && <Notice>This order is waiting for online payment. Show the QR so the customer can pay at the door.</Notice>}
    </div>
  );
}
