"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowDownToLine, ArrowLeft, Check, CreditCard, KeyRound, MapPin, MessageCircle, Phone, RefreshCw } from "lucide-react";
import { useParams } from "next/navigation";
import { session } from "@/lib/session";
import { useDialogs } from "@/lib/dialogs";
import type { TrackingInfo } from "@/lib/models";
import { api, downloadBlob, formatDate, messageOf, money } from "@/lib/api";
import { payWithRazorpay } from "@/lib/razorpay";
import type { OrderSummary } from "@/lib/types";
import { mapLink, pinOf } from "@/lib/geo";
import { customerCanCancel, describeOrder } from "@/lib/order-status";
import { formatCountdown } from "@/lib/forms";
import { OrderSkeleton } from "@/components/ui/Skeleton";

type StoredOtp = { otp: string; expiresAt: number };
const otpKey = (id: string) => `cc_otp_${id}`;
function readOtp(id: string): StoredOtp | null {
  try { const raw = sessionStorage.getItem(otpKey(id)); if (!raw) return null; const v = JSON.parse(raw) as StoredOtp; return v.expiresAt > Date.now() ? v : null; } catch { return null; }
}

export function OrderDetailExperience() {
  const params = useParams<{ id: string }>(); const id = params.id; const dialogs = useDialogs();
  const [order, setOrder] = useState<OrderSummary | null>(null); const [error, setError] = useState(""); const [paymentNotice, setPaymentNotice] = useState(""); const [busy, setBusy] = useState(false); const [tracking, setTracking] = useState<TrackingInfo | null>(null); const [riderNearby, setRiderNearby] = useState(false);
  const [code, setCode] = useState<StoredOtp | null>(null); const [codeBusy, setCodeBusy] = useState(false); const [, setTick] = useState(0);
  const guestToken = typeof window !== "undefined" ? (sessionStorage.getItem(`cc_guest_${id}`) || localStorage.getItem(`cc_guest_${id}`) || undefined) : undefined;
  const load = async () => {
    setBusy(true); setError("");
    try {
      const current = await api<OrderSummary>(`/orders/${id}`, { guestToken });
      setOrder(current);
      if (current.order_type === "delivery" && !["delivered", "completed", "cancelled", "rejected"].includes(current.status)) {
        try { setTracking(await api<TrackingInfo>(`/tracking/orders/${id}`, { guestToken })); } catch { setTracking(null); }
      } else setTracking(null);
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  };
  useEffect(() => {
    const syncError = sessionStorage.getItem("cc_cashfree_return_error");
    if (syncError) { setPaymentNotice(syncError); sessionStorage.removeItem("cc_cashfree_return_error"); }
    const paymentError = sessionStorage.getItem("cc_payment_error");
    if (paymentError) { setPaymentNotice(paymentError); sessionStorage.removeItem("cc_payment_error"); }
    // Back from Razorpay (redirect mode in the app): ?payment=paid|failed|cancelled|pending|error[&reason=...]
    const params = new URLSearchParams(window.location.search); const result = params.get("payment");
    if (result) {
      const reason = params.get("reason") || "";
      if (result === "failed") setPaymentNotice(reason ? `Payment failed: ${reason}` : "Payment failed.");
      else if (result === "cancelled") setPaymentNotice("Payment was cancelled.");
      else if (result === "error" || result === "pending") setPaymentNotice(reason || (result === "pending" ? "Your bank has not confirmed the payment yet." : ""));
      window.history.replaceState(null, "", window.location.pathname);   // a refresh must not repeat the message
      if (result !== "paid") void api(`/payments/orders/${id}/sync`, { method: "POST", guestToken }).then(() => load()).catch(() => undefined);
    }
    void load();
  }, [id]);
  useEffect(() => { setCode(readOtp(id)); }, [id]);
  useEffect(() => { if (!code) return; const t = setInterval(() => { setTick((n) => n + 1); if (code.expiresAt <= Date.now()) setCode(null); }, 1000); return () => clearInterval(t); }, [code]);
  useEffect(() => {
    const token = session.accessToken();
    if (!token && !guestToken) return;
    const base = new URL(process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"); base.protocol = base.protocol === "https:" ? "wss:" : "ws:"; base.pathname = "/api/v1/ws";
    if (token) base.searchParams.set("token", token);
    else { base.searchParams.set("guest_token", guestToken || ""); base.searchParams.set("order_id", id); }
    let socket: WebSocket | null = null; let retry: ReturnType<typeof setTimeout> | null = null; let stop = false;
    const connect = () => { if (stop) return; socket = new WebSocket(base.toString()); socket.onopen = () => socket?.send(JSON.stringify({ type: "subscribe", topic: `order:${id}` })); socket.onmessage = (e) => { try { const msg = JSON.parse(e.data); if (msg.type === "delivery.rider_nearby") setRiderNearby(true); if (msg.type?.startsWith("order.") || msg.type?.startsWith("payment.") || msg.type === "tracking.location") void load(); } catch { /* ignore */ } }; socket.onclose = () => { if (!stop) retry = setTimeout(connect, 2500); }; };
    connect(); return () => { stop = true; if (retry) clearTimeout(retry); socket?.close(); };
  }, [id]);
  const cancel = async () => { const answer = await dialogs.form({ title: "Cancel this order?", submitLabel: "Cancel order", danger: true, fields: [{ name: "reason", label: "Why would you like to cancel?", type: "textarea", required: true, maxLength: 300 }] }); if (!answer) return; try { await api(`/orders/${id}/cancel`, { method: "POST", body: JSON.stringify({ reason: answer.reason }), guestToken }); await load(); } catch (e) { setError(messageOf(e)); } };
  const showCode = async () => {
    setCodeBusy(true); setError("");
    try {
      const result = await api<{ otp: string; valid_minutes: number }>(`/deliveries/orders/${id}/otp`, { method: "POST", guestToken });
      const stored = { otp: result.otp, expiresAt: Date.now() + result.valid_minutes * 60_000 };
      try { sessionStorage.setItem(otpKey(id), JSON.stringify(stored)); } catch { /* private mode: the code still shows on screen */ }
      setCode(stored);
    } catch (e) { setError(messageOf(e)); }
    finally { setCodeBusy(false); }
  };
  const payNow = async () => { setBusy(true); setError(""); try { await payWithRazorpay(id, { guestToken }); } catch (e) { setError(messageOf(e)); setBusy(false); } };
  const syncPayment = async () => { setBusy(true); setError(""); try { await api(`/payments/orders/${id}/sync`, { method: "POST", guestToken }); await load(); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); } };
  const downloadInvoice = async () => { setBusy(true); setError(""); try { const blob = await api<Blob>(`/invoices/order/${id}/pdf`, { guestToken }); await downloadBlob(blob, `${order?.order_number || "crescent-invoice"}.pdf`); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); } };
  if (error && !order) return <main className="container" style={{ paddingTop: 30 }}><div className="error-box">{error}</div><Link href="/orders" className="text-link">Back to orders</Link></main>;
  if (!order) return <main className="container order-page" style={{ paddingTop: 30 }}>{error ? <div className="error-box" role="alert">{error}</div> : <OrderSkeleton />}</main>;
  const info = describeOrder(order.order_type, order.status, order.payment_method);
  const onlineUnpaid = order.payment_method !== "cash" && !["paid", "refunded"].includes(order.payment_status);
  const cashDue = order.payment_method === "cash" && order.payment_status !== "paid";
  const codeSecondsLeft = code ? Math.max(0, Math.round((code.expiresAt - Date.now()) / 1000)) : 0;
  return <main className="container order-page" style={{ paddingTop: 14, paddingBottom: 40 }}>
    <div className="order-top"><Link href="/orders" className="text-link"><ArrowLeft size={17} /> My orders</Link><button className="icon-button" onClick={() => void load()} disabled={busy} aria-label="Refresh order"><RefreshCw size={18} /></button></div>
    {error && <div className="error-box" role="alert">{error}</div>}
    {paymentNotice && <div className="notice" role="status">{paymentNotice} {onlineUnpaid ? "If money was deducted, tap “Check payment”. Otherwise tap “Pay now” to try again." : ""}</div>}
    {riderNearby && order.status === "out_for_delivery" && <div className="success-box" role="status"><b>Your rider is nearby!</b> Have your delivery code ready{cashDue ? " and your payment (cash or UPI)" : ""}.</div>}

    <section className={`status-card ${info.tone}`} aria-live="polite">
      <div className="status-icon" aria-hidden="true">{info.tone === "problem" ? <AlertTriangle size={26} /> : info.tone === "done" ? <Check size={26} /> : <span className="pulse" />}</div>
      <div><h1>{info.headline}</h1><p>{info.detail}</p><small>{order.order_number} · {formatDate(order.created_at)} · {order.order_type.replaceAll("_", " ")}</small></div>
    </section>

    {info.steps.length > 0 && <ol className="tracker" aria-label="Order progress">{info.steps.map((label, i) => <li key={label} className={i < info.stepIndex || info.tone === "done" ? "done" : i === info.stepIndex ? "current" : ""} aria-current={i === info.stepIndex ? "step" : undefined}><span>{i < info.stepIndex || info.tone === "done" ? <Check size={13} aria-hidden="true" /> : i + 1}</span><em>{label}</em></li>)}</ol>}

    {order.order_type === "delivery" && order.status === "out_for_delivery" && <section className="otp-card" aria-label="Delivery code">
      <KeyRound size={22} aria-hidden="true" />
      {code ? <>
        <p>Your delivery code</p>
        <div className="otp-digits" aria-label={`Delivery code ${code.otp.split("").join(" ")}`}>{code.otp.split("").map((d, i) => <span key={i}>{d}</span>)}</div>
        <small>Tell this code to the rider only when you receive your food. Valid for {formatCountdown(codeSecondsLeft)}.</small>
        <button className="text-link" onClick={() => void showCode()} disabled={codeBusy}>{codeBusy ? "Getting a new code…" : "Code not working? Get a new one"}</button>
      </> : <>
        <p>Your rider will ask for a delivery code when they arrive.</p>
        <button className="gold-button" onClick={() => void showCode()} disabled={codeBusy}>{codeBusy ? "Getting your code…" : "Show my delivery code"}</button>
        <small>Showing a code replaces any code sent earlier, so use the one on this screen.</small>
      </>}
    </section>}

    {order.delivery?.rider && <section className="panel rider-card"><div><small className="muted">Your rider</small><b>{order.delivery.rider.name}</b></div><div className="action-row"><a className="small-button" href={`tel:${order.delivery.rider.phone}`}><Phone size={14} /> Call</a><a className="small-button" target="_blank" rel="noreferrer" href={`https://wa.me/${order.delivery.rider.phone.replace(/\D/g, "")}`}><MessageCircle size={14} /> WhatsApp</a></div>
      {tracking?.tracking_active && tracking.location && <a className="text-link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${tracking.location.latitude},${tracking.location.longitude}`}><MapPin size={14} /> See rider on map{tracking.stale ? " (location may be old)" : ""}</a>}
    </section>}

    {onlineUnpaid && order.payment_method === "razorpay" && order.status === "payment_pending" && <button className="gold-button" style={{ width: "100%", marginBottom: 8 }} onClick={() => void payNow()} disabled={busy}><CreditCard size={15} /> Pay now · {money(order.total_paise)}</button>}
    {onlineUnpaid && order.status !== "cancelled" && order.status !== "rejected" && <button className="outline-button" style={{ width: "100%" }} onClick={() => void syncPayment()} disabled={busy}><RefreshCw size={15} /> Check payment</button>}

    <section className="panel"><h2 style={{ marginTop: 0, fontSize: 18 }}>Your order</h2>
      {(order.items || []).map((raw, i) => <div key={String(raw.id || i)} className="bill-row"><span>{String(raw.quantity || 1)} × {String(raw.name || "Menu item")}</span><b>{money(Number(raw.line_total_paise || 0))}</b></div>)}
      <div className="bill-row grand"><span>Total</span><b>{money(order.total_paise)}</b></div>
      <p className="muted" style={{ fontSize: 13 }}>{order.payment_method === "cash" ? (order.order_type === "delivery" ? "Cash on delivery" : "Pay at the cafe") : "Paid online"} · {order.payment_status === "paid" ? "Paid" : order.payment_status.replaceAll("_", " ")}</p>
      {order.delivery_address && <div style={{ marginTop: 10 }}><small className="muted">Delivering to</small><p style={{ margin: "4px 0" }}>{String(order.delivery_address.line1 || "")}, {String(order.delivery_address.postal_code || "")}</p><a className="text-link" target="_blank" rel="noreferrer" href={pinOf(order.delivery_address) ? mapLink(pinOf(order.delivery_address)!) : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${String(order.delivery_address.line1 || "")}, ${String(order.delivery_address.postal_code || "")}`)}`}><MapPin size={14} /> {pinOf(order.delivery_address) ? "Open your pinned location" : "Open map"}</a></div>}
      <div className="action-row" style={{ marginTop: 12 }}>
        <button className="small-button" onClick={() => void downloadInvoice()} disabled={busy}><ArrowDownToLine size={14} /> Invoice</button>
        {customerCanCancel(order.status) && <button className="small-button danger" onClick={() => void cancel()}>Cancel order</button>}
      </div>
    </section>
  </main>;
}
