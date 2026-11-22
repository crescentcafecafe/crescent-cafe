"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Banknote, Bike, Check, CreditCard, LockKeyhole, MapPin, Pencil, Store, Tag, UtensilsCrossed, X } from "lucide-react";
import { api, idempotencyKey, messageOf, money } from "@/lib/api";
import { isAndroidApp } from "@/lib/native";
import { payWithRazorpay } from "@/lib/razorpay";
import { useAuth } from "@/lib/auth";
import { useCart } from "@/lib/cart";
import type { CartLine, OrderSummary } from "@/lib/types";
import type { SavedAddress } from "@/lib/models";
import { addressLine } from "@/components/AddressBook";
import { LocationPicker } from "@/components/LocationPicker";
import type { PickedLocation } from "@/components/LocationPicker";
import type { GeoPoint } from "@/lib/geo";
import { cleanPhone } from "@/lib/format";
import { readDeliverTo } from "@/lib/deliver-to";
import type { DeliverTo } from "@/lib/deliver-to";
import { checkoutStepOf, validateCheckout } from "@/lib/forms";
import type { CheckoutErrors, CheckoutField } from "@/lib/forms";
import { ErrorSummary, focusField, TextAreaField, TextField } from "@/components/ui/Field";

type Quote = { subtotal_paise: number; discount_paise: number; tax_paise: number; delivery_charge_paise: number; total_paise: number; currency?: string; coupon_code?: string | null };
type PaymentMethod = "cash" | "razorpay" | "cashfree";
type OrderType = "delivery" | "pickup" | "dine_in";
type Initiated = { payment_id: string; gateway: string; amount_paise: number; currency: string; client_payload: Record<string, unknown> };

declare global {
  interface Window { Cashfree?: (config: { mode: string }) => { checkout: (options: Record<string, unknown>) => Promise<unknown> }; }
}

const STEPS = ["Details", "Payment", "Review"] as const;

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) { resolve(); return; }
    const script = document.createElement("script");
    script.src = src; script.async = true; script.onload = () => resolve();
    script.onerror = () => reject(new Error("Payment could not be opened. Check your connection and try again."));
    document.body.appendChild(script);
  });
}

function unitPrice(l: CartLine) {
  const variant = l.item.variants?.find((v) => v.id === l.variantId);
  const extras = (l.item.addons || []).filter((a) => l.addonIds.includes(a.id)).reduce((s, a) => s + a.price_paise, 0);
  return (variant?.price_paise ?? l.item.price_paise) + extras;
}

const typeInfo: Record<OrderType, { label: string; icon: React.ReactNode }> = {
  delivery: { label: "Delivery", icon: <Bike size={18} aria-hidden="true" /> },
  pickup: { label: "Pickup", icon: <Store size={18} aria-hidden="true" /> },
  dine_in: { label: "Dine in", icon: <UtensilsCrossed size={18} aria-hidden="true" /> },
};

function paymentCopy(m: PaymentMethod, orderType: OrderType) {
  if (m === "cash") return { title: orderType === "delivery" ? "Cash on delivery" : "Pay at the cafe", note: orderType === "delivery" ? "Pay the rider in cash or UPI when your food arrives." : "Pay at the counter when you collect or finish.", icon: <Banknote size={22} aria-hidden="true" /> };
  return { title: `Pay online (${m === "razorpay" ? "Razorpay" : "Cashfree"})`, note: "UPI, cards and net banking.", icon: <CreditCard size={22} aria-hidden="true" /> };
}

export function CheckoutExperience() {
  const { role, ready } = useAuth();
  const { lines, clear, estimatedTotal } = useCart();
  const [step, setStep] = useState(0);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [methodsLoaded, setMethodsLoaded] = useState(false);
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [orderType, setOrderType] = useState<OrderType>("delivery");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">("");
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [email, setEmail] = useState("");
  const [editContact, setEditContact] = useState(false);
  const [line1, setLine1] = useState(""); const [line2, setLine2] = useState(""); const [landmark, setLandmark] = useState(""); const [city, setCity] = useState(""); const [postal, setPostal] = useState("");
  const [instructions, setInstructions] = useState("");
  const [couponInput, setCouponInput] = useState(""); const [appliedCoupon, setAppliedCoupon] = useState(""); const [couponMsg, setCouponMsg] = useState<{ ok: boolean; text: string } | null>(null); const [couponBusy, setCouponBusy] = useState(false);
  const [hasTableSession, setHasTableSession] = useState(false);
  const [saved, setSaved] = useState<SavedAddress[]>([]); const [savedId, setSavedId] = useState(""); const [saveAddress, setSaveAddress] = useState(false);
  const [geo, setGeo] = useState<{ point: GeoPoint; source: "gps" | "pin" } | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null); const [quoteError, setQuoteError] = useState("");
  const [errors, setErrors] = useState<CheckoutErrors>({});
  const [submitError, setSubmitError] = useState(""); const [busy, setBusy] = useState(false); const [stage, setStage] = useState("");
  const [focusId, setFocusId] = useState<string | null>(null);

  const signedIn = role === "customer";
  const guestAllowed = settings?.guest_checkout_enabled !== false;

  const pickSaved = (a: SavedAddress) => {
    setSavedId(a.id); setLine1(a.line1); setLine2(a.line2 || ""); setLandmark(a.landmark || ""); setCity(a.city || ""); setPostal(a.postal_code); setSaveAddress(false);
    setGeo(a.latitude != null && a.longitude != null ? { point: { latitude: a.latitude, longitude: a.longitude, accuracy_m: null }, source: a.location_source === "pin" ? "pin" : "gps" } : null);
  };
  const applyDeliverTo = (d: DeliverTo) => {
    setSavedId(""); setLine1(d.line1); setLine2(d.line2 || ""); setLandmark(d.landmark || ""); setCity(d.city || ""); setPostal(d.postal_code); setSaveAddress(false);
    setGeo(d.latitude != null && d.longitude != null ? { point: { latitude: d.latitude, longitude: d.longitude, accuracy_m: null }, source: d.source === "pin" ? "pin" : "gps" } : null);
  };
  const newAddress = () => { setSavedId(""); setLine1(""); setLine2(""); setLandmark(""); setCity(""); setPostal(""); setGeo(null); };
  const applyPicked = (picked: PickedLocation) => {
    setGeo({ point: picked.point, source: picked.source }); setSavedId(""); setSaveAddress(true);
    const a = picked.address;
    if (a) { if (a.line1) setLine1(a.line1); if (a.city) setCity(a.city); if (a.postal_code) setPostal(a.postal_code); if (a.line2 && !line2.trim()) setLine2(a.line2); }
  };
  const geoFields = () => geo ? { latitude: geo.point.latitude, longitude: geo.point.longitude, accuracy_m: geo.point.accuracy_m ?? undefined, location_source: geo.source } : {};
  const orderItems = useMemo(() => lines.map((l) => ({ menu_item_id: l.item.id, quantity: l.quantity, ...(l.variantId ? { variant_id: l.variantId } : {}), addons: l.addonIds.map((id) => ({ addon_id: id, quantity: 1 })) })), [lines]);

  useEffect(() => {
    const hasTable = Boolean(window.sessionStorage.getItem("cc_table_session_token"));
    setHasTableSession(hasTable);
    if (hasTable) setOrderType("dine_in");
    api<{ methods: PaymentMethod[] }>("/payments/methods").then((r) => { const m = r.methods || []; setMethods(m); if (m.length) setPaymentMethod((cur) => cur || m[0]); }).catch(() => setMethods([])).finally(() => setMethodsLoaded(true));
    api<Record<string, unknown>>("/settings/public").then((s) => { setSettings(s); if (s.delivery_enabled === false && !window.sessionStorage.getItem("cc_table_session_token")) setOrderType(s.pickup_enabled === false ? "delivery" : "pickup"); }).catch(() => setSettings(null));
  }, []);
  useEffect(() => { if (!signedIn) { const d = readDeliverTo(); if (d) applyDeliverTo(d); } // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per sign-in state
  }, [signedIn]);
  useEffect(() => {
    if (!signedIn) return;
    api<SavedAddress[]>("/customers/me/addresses").then((rows) => {
      setSaved(rows);
      const chosen = readDeliverTo(); const match = chosen?.id ? rows.find((a) => a.id === chosen.id) : undefined;
      if (match) pickSaved(match); else if (chosen && !chosen.id) applyDeliverTo(chosen); else { const d = rows.find((a) => a.is_default) ?? rows[0]; if (d) pickSaved(d); }
    }).catch(() => setSaved([]));
    api<Record<string, unknown>>("/customers/me").then((p) => { setName(String(p.name || "")); setPhone(String(p.phone || "")); setEmail(String(p.email || "")); }).catch(() => undefined);
  }, [signedIn]);

  const addressReady = orderType !== "delivery" || (line1.trim().length >= 3 && postal.trim().length >= 3);
  const buildQuoteBody = (coupon: string) => ({
    order_type: orderType, items: orderItems, coupon_code: coupon || undefined, customer_phone: phone || undefined,
    ...(orderType === "delivery" ? { delivery_address: { line1, line2: line2 || undefined, landmark: landmark || undefined, city: city || undefined, postal_code: postal, ...geoFields() } } : {}),
  });
  useEffect(() => {
    if (lines.length === 0 || (orderType === "dine_in" && !hasTableSession) || !addressReady) { setQuote(null); setQuoteError(""); return; }
    const timer = setTimeout(async () => {
      setQuoteError("");
      try { setQuote(await api<Quote>("/orders/quote", { method: "POST", body: JSON.stringify(buildQuoteBody(appliedCoupon)) })); }
      catch (e) { setQuote(null); setQuoteError(messageOf(e)); }
    }, 350);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- buildQuoteBody only reads the values listed here
  }, [lines.length, orderType, orderItems, appliedCoupon, phone, line1, line2, landmark, city, postal, hasTableSession, geo, addressReady]);

  useEffect(() => { if (!focusId) return; const t = window.setTimeout(() => { focusField(focusId); setFocusId(null); }, 60); return () => window.clearTimeout(t); }, [focusId, step]);

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) { setCouponMsg({ ok: false, text: "Type a coupon code first." }); return; }
    setCouponBusy(true); setCouponMsg(null);
    try {
      const q = await api<Quote>("/orders/quote", { method: "POST", body: JSON.stringify(buildQuoteBody(code)) });
      setAppliedCoupon(code); setQuote(q); setCouponInput("");
      setCouponMsg({ ok: true, text: q.discount_paise > 0 ? `${code} applied. You save ${money(q.discount_paise)}.` : `${code} applied.` });
    } catch (e) { setCouponMsg({ ok: false, text: messageOf(e) }); }
    finally { setCouponBusy(false); }
  };
  const removeCoupon = () => { setAppliedCoupon(""); setCouponMsg(null); };

  const check = (): CheckoutErrors => validateCheckout({
    orderType, name, phone, email, line1, postal, hasTableSession, signedIn, guestCheckoutAllowed: guestAllowed,
    paymentChosen: Boolean(paymentMethod && methods.includes(paymentMethod)), paymentAvailable: methods.length > 0, cartEmpty: lines.length === 0,
  });
  const fieldId = (f: CheckoutField) => (f === "payment" ? "co-payment" : f === "table" || f === "signin" ? "co-top" : `co-${f}`);
  const showProblems = (found: CheckoutErrors, upToStep: number) => {
    const order: CheckoutField[] = ["signin", "table", "name", "phone", "email", "line1", "postal", "payment"];
    const relevant = order.filter((f) => found[f] && checkoutStepOf(f) <= upToStep);
    setErrors(Object.fromEntries(relevant.map((f) => [f, found[f]])) as CheckoutErrors);
    if (!relevant.length) return true;
    const first = relevant[0]; const targetStep = checkoutStepOf(first);
    if (targetStep !== step) setStep(targetStep);
    if (first === "name" || first === "phone") setEditContact(true);
    setFocusId(fieldId(first));
    return false;
  };

  const next = () => {
    setSubmitError("");
    if (!showProblems(check(), step)) return;
    setStep((s) => Math.min(2, s + 1)); window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const back = () => { setSubmitError(""); setErrors({}); setStep((s) => Math.max(0, s - 1)); window.scrollTo({ top: 0, behavior: "smooth" }); };

  const placeOrder = async () => {
    setSubmitError("");
    if (lines.length === 0) { setSubmitError("Your cart is empty."); return; }
    if (!showProblems(check(), 2)) return;
    const method = paymentMethod as PaymentMethod;
    setBusy(true); setStage("Placing your order…");
    try {
      const body = {
        order_type: orderType, items: orderItems, payment_method: method, source: "qr_web", customer_name: name.trim(), customer_phone: cleanPhone(phone),
        customer_email: email.trim() || undefined, coupon_code: appliedCoupon || undefined, special_instructions: instructions.trim() || undefined,
        ...(orderType === "delivery" ? { delivery_address: { line1: line1.trim(), line2: line2.trim() || undefined, landmark: landmark.trim() || undefined, city: city.trim() || undefined, postal_code: postal.trim(), ...geoFields() } } : {}),
        ...(orderType === "dine_in" ? { table_session_token: sessionStorage.getItem("cc_table_session_token") } : {}),
      };
      const placed = await api<{ order: OrderSummary; guest_token?: string | null }>("/orders", { method: "POST", headers: { "Idempotency-Key": idempotencyKey() }, body: JSON.stringify(body) });
      const orderId = placed.order.id;
      if (placed.guest_token) {
        sessionStorage.setItem(`cc_guest_${orderId}`, placed.guest_token);
        // The app can be sent to the background while the customer pays in a bank or UPI app; Android may then restart it and wipe sessionStorage.
        if (isAndroidApp()) { try { localStorage.setItem(`cc_guest_${orderId}`, placed.guest_token); } catch { /* ignore */ } }
      }
      if (signedIn && orderType === "delivery" && saveAddress && !savedId) {
        // Best effort: a failure here must never block an order that was already placed.
        void api("/customers/me/addresses", { method: "POST", body: JSON.stringify({ label: "home", line1: line1.trim(), line2: line2.trim() || null, landmark: landmark.trim() || null, city: city.trim() || null, postal_code: postal.trim(), is_default: saved.length === 0, ...(geo ? { latitude: geo.point.latitude, longitude: geo.point.longitude, location_source: geo.source } : {}) }) }).catch(() => undefined);
      }
      clear();
      if (method === "cash") { window.location.href = `/orders/${orderId}`; return; }
      setStage("Opening secure payment…");
      const guestToken = placed.guest_token || undefined;
      const init = await api<Initiated>(`/payments/orders/${orderId}/initiate`, { method: "POST", body: JSON.stringify({ gateway: method }), guestToken });
      const payload = init.client_payload || {};
      if (method === "razorpay") { await payWithRazorpay(orderId, { guestToken, payload }); return; }
      if (method === "cashfree") {
        await loadScript("https://sdk.cashfree.com/js/v3/cashfree.js");
        if (!window.Cashfree) throw new Error("Online payment is not available in this browser. Your order is saved. Open it from My Orders to pay.");
        const cf = window.Cashfree({ mode: String(payload.environment || "sandbox") });
        await cf.checkout({ paymentSessionId: String(payload.payment_session_id || ""), redirectTarget: "_self" });
        return;
      }
      window.location.href = `/orders/${orderId}`;
    } catch (e) { setSubmitError(messageOf(e)); setStage(""); }
    finally { setBusy(false); }
  };

  const onSubmit = (e: React.FormEvent) => { e.preventDefault(); if (busy) return; if (step < 2) next(); else void placeOrder(); };

  if (!ready) return <main className="container checkout"><div className="empty-state">Getting your checkout ready…</div></main>;
  if (role && role !== "customer") return <main className="container checkout"><div className="notice">Please sign in with a customer account to place an order.</div><Link className="gold-button" href="/login">Customer sign in</Link></main>;
  if (lines.length === 0) return <main className="container checkout"><div className="empty-state"><strong>Your cart is empty</strong><Link className="gold-button" href="/menu" style={{ marginTop: 14 }}>Browse the menu</Link></div></main>;

  const enabledTypes: OrderType[] = ([
    settings?.delivery_enabled === false ? null : "delivery",
    settings?.pickup_enabled === false ? null : "pickup",
    hasTableSession && settings?.dine_in_enabled !== false ? "dine_in" : null,
  ].filter(Boolean) as OrderType[]);
  const total = quote?.total_paise ?? estimatedTotal;
  const contactOk = Boolean(name.trim() && phone.trim() && !errors.name && !errors.phone);
  const showContactSummary = signedIn && contactOk && !editContact;
  const addressText = [line1, line2, landmark, city, postal].filter((x) => x.trim()).join(", ");
  const buttonLabel = busy ? (stage || "Please wait…") : step < 2 ? (step === 0 ? "Continue to payment" : "Review order") : method_label();
  function method_label() { return paymentMethod && paymentMethod !== "cash" ? `Pay ${money(total)}` : `Place order · ${money(total)}`; }

  const Bill = () => (
    <div className="bill" aria-label="Bill details">
      {lines.map((l) => <div className="bill-row" key={l.key}><span>{l.quantity} × {l.item.name}</span><b>{money(unitPrice(l) * l.quantity)}</b></div>)}
      <hr />
      {quote ? <>
        <div className="bill-row"><span>Item total</span><b>{money(quote.subtotal_paise)}</b></div>
        {quote.discount_paise > 0 && <div className="bill-row good"><span>Discount{appliedCoupon ? ` (${appliedCoupon})` : ""}</span><b>−{money(quote.discount_paise)}</b></div>}
        {quote.tax_paise > 0 && <div className="bill-row"><span>Taxes</span><b>{money(quote.tax_paise)}</b></div>}
        {orderType === "delivery" && <div className="bill-row"><span>Delivery fee</span><b>{quote.delivery_charge_paise > 0 ? money(quote.delivery_charge_paise) : "Free"}</b></div>}
        <div className="bill-row grand"><span>To pay</span><b>{money(quote.total_paise)}</b></div>
      </> : <>
        <div className="bill-row"><span>Item total</span><b>{money(estimatedTotal)}</b></div>
        <p className="field-hint" style={{ margin: "6px 0 0" }}>{orderType === "delivery" && !addressReady ? "Delivery fee and taxes are added once you enter your address." : "Taxes and fees are added to the final total."}</p>
      </>}
    </div>
  );

  return <main className="container checkout" id="co-top" tabIndex={-1}>
    <header className="checkout-head">
      {step === 0 ? <Link href="/cart" className="icon-button" aria-label="Back to cart"><ArrowLeft /></Link> : <button type="button" className="icon-button" onClick={back} aria-label="Go back one step"><ArrowLeft /></button>}
      <div><h1>Checkout</h1><p>Step {step + 1} of 3 · {STEPS[step]}</p></div>
    </header>
    <ol className="steps" aria-label="Checkout progress">{STEPS.map((s, i) => <li key={s} className={i < step ? "done" : i === step ? "current" : ""} aria-current={i === step ? "step" : undefined}><span>{i < step ? <Check size={14} aria-hidden="true" /> : i + 1}</span>{s}</li>)}</ol>

    <form onSubmit={onSubmit} noValidate>
      <ErrorSummary items={[{ id: "co-name", message: errors.name }, { id: "co-phone", message: errors.phone }, { id: "co-email", message: errors.email }, { id: "co-line1", message: errors.line1 }, { id: "co-postal", message: errors.postal }, { id: "co-payment", message: errors.payment }]} />
      {errors.signin && <div className="error-box" role="alert">{errors.signin} <Link className="text-link" href="/login">Sign in</Link></div>}
      {!signedIn && guestAllowed && step === 0 && <div className="notice">Have an account? <Link className="text-link" href="/login">Sign in</Link> to use saved addresses and track orders.</div>}

      {step < 2 && <details className="mini-summary"><summary>{lines.reduce((n, l) => n + l.quantity, 0)} items · {money(estimatedTotal)}</summary><Bill /></details>}

      {step === 0 && <section className="card" aria-label="Order details">
        {enabledTypes.length > 1 && <div className="segmented" role="radiogroup" aria-label="How do you want your order?">{enabledTypes.map((t) => <button key={t} type="button" role="radio" aria-checked={orderType === t} className={orderType === t ? "active" : ""} onClick={() => { setOrderType(t); setErrors({}); }}>{typeInfo[t].icon}{typeInfo[t].label}</button>)}</div>}
        {!hasTableSession && <p className="field-hint">Eating at the cafe? Scan the QR code on your table to order for dine-in.</p>}
        {errors.table && <div className="error-box" role="alert">{errors.table} <Link className="text-link" href="/scan">Scan QR</Link></div>}

        <h2 className="card-title">Who should we call?</h2>
        {showContactSummary ? <div className="contact-card"><div><b>{name}</b><span>{phone}</span></div><button type="button" className="text-link" onClick={() => setEditContact(true)}><Pencil size={14} aria-hidden="true" /> Edit</button></div> : <div className="form-grid">
          <TextField id="co-name" label="Your name" value={name} onChange={(e) => { setName(e.target.value); setErrors((p) => ({ ...p, name: undefined })); }} autoComplete="name" error={errors.name} />
          <TextField id="co-phone" label="Mobile number" value={phone} onChange={(e) => { setPhone(e.target.value); setErrors((p) => ({ ...p, phone: undefined })); }} inputMode="tel" autoComplete="tel" placeholder="98765 43210" error={errors.phone} hint="The cafe or rider may call you about this order." />
          {!signedIn && <div className="full"><TextField id="co-email" label="Email" optional type="email" value={email} onChange={(e) => { setEmail(e.target.value); setErrors((p) => ({ ...p, email: undefined })); }} autoComplete="email" error={errors.email} hint="For your receipt." /></div>}
        </div>}

        {orderType === "delivery" && <>
          <h2 className="card-title"><MapPin size={18} aria-hidden="true" /> Where should we deliver?</h2>
          <LocationPicker point={geo?.point ?? null} source={geo?.source ?? "manual"} onPick={applyPicked} onClear={() => setGeo(null)} />
          {!geo && <p className="field-hint">Pinning your location helps the rider find you faster.</p>}
          {saved.length > 0 && <div className="address-chips" role="radiogroup" aria-label="Saved addresses">
            {saved.map((a) => <button key={a.id} type="button" role="radio" aria-checked={savedId === a.id} className={`choice-card${savedId === a.id ? " active" : ""}`} onClick={() => { pickSaved(a); setErrors((p) => ({ ...p, line1: undefined, postal: undefined })); }}><b>{a.label[0].toUpperCase() + a.label.slice(1)}</b><span>{addressLine(a)}</span></button>)}
            <button type="button" role="radio" aria-checked={savedId === ""} className={`choice-card${savedId === "" ? " active" : ""}`} onClick={newAddress}><b>+ New address</b></button>
          </div>}
          <div className="form-grid">
            <div className="full"><TextField id="co-line1" label="House / flat and street" value={line1} onChange={(e) => { setLine1(e.target.value); setErrors((p) => ({ ...p, line1: undefined })); }} autoComplete="address-line1" placeholder="e.g. 12, 3rd Cross, MG Road" error={errors.line1} /></div>
            <TextField id="co-postal" label="PIN code" value={postal} onChange={(e) => { setPostal(e.target.value); setErrors((p) => ({ ...p, postal: undefined })); }} inputMode="numeric" autoComplete="postal-code" error={errors.postal} />
            <TextField id="co-landmark" label="Landmark" optional value={landmark} onChange={(e) => setLandmark(e.target.value)} placeholder="Near…" />
          </div>
          <details className="more"><summary>More address details</summary><div className="form-grid"><TextField id="co-line2" label="Apartment, floor, area" optional value={line2} onChange={(e) => setLine2(e.target.value)} /><TextField id="co-city" label="City" optional value={city} onChange={(e) => setCity(e.target.value)} /></div></details>
          {signedIn && !savedId && <label className="check-line"><input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} /> Save this address for next time</label>}
          {quoteError && addressReady && <div className="error-box" role="alert">{quoteError}</div>}
        </>}
        {orderType === "pickup" && <div className="notice">You will collect your order at the cafe counter. We will tell you when it is ready.</div>}
        {orderType === "dine_in" && <div className="notice">Your order will be brought to your table.</div>}
      </section>}

      {step === 1 && <section className="card" aria-label="Payment">
        <h2 className="card-title">How would you like to pay?</h2>
        <div id="co-payment" tabIndex={-1} role="radiogroup" aria-label="Payment method" aria-invalid={errors.payment ? true : undefined} className="payment-list">
          {!methodsLoaded ? <p className="muted">Loading payment options…</p> : methods.map((m) => { const c = paymentCopy(m, orderType); return <button key={m} type="button" role="radio" aria-checked={paymentMethod === m} className={`choice-card pay${paymentMethod === m ? " active" : ""}`} onClick={() => { setPaymentMethod(m); setErrors((p) => ({ ...p, payment: undefined })); }}>{c.icon}<span><b>{c.title}</b><small>{c.note}</small></span>{paymentMethod === m && <Check size={18} aria-hidden="true" />}</button>; })}
        </div>
        {errors.payment && <small className="field-error" role="alert">{errors.payment}</small>}

        <h2 className="card-title"><Tag size={18} aria-hidden="true" /> Coupon</h2>
        {appliedCoupon ? <div className="coupon-applied"><span><Check size={16} aria-hidden="true" /> <b>{appliedCoupon}</b> applied{quote && quote.discount_paise > 0 ? ` · you save ${money(quote.discount_paise)}` : ""}</span><button type="button" className="text-link" onClick={removeCoupon}><X size={14} aria-hidden="true" /> Remove</button></div> : <>
          <div className="coupon-row"><input id="co-coupon" className="input" value={couponInput} onChange={(e) => { setCouponInput(e.target.value.toUpperCase()); setCouponMsg(null); }} placeholder="Enter coupon code" aria-label="Coupon code" aria-describedby="co-coupon-msg" autoCapitalize="characters" /><button type="button" className="outline-button" onClick={() => void applyCoupon()} disabled={couponBusy}>{couponBusy ? "Checking…" : "Apply"}</button></div>
          {couponMsg && <small id="co-coupon-msg" className={couponMsg.ok ? "field-ok" : "field-error"} role="alert">{couponMsg.text}</small>}
        </>}
        <details className="more"><summary>Add a note for the cafe</summary><TextAreaField id="co-notes" label="Special instructions" optional value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="Less spicy, no onions…" maxLength={300} /></details>
      </section>}

      {step === 2 && <>
        <section className="card" aria-label="Your details">
          <div className="review-head"><h2 className="card-title">{typeInfo[orderType].label}</h2><button type="button" className="text-link" onClick={() => setStep(0)}><Pencil size={14} aria-hidden="true" /> Edit</button></div>
          <p className="review-line"><b>{name}</b> · {phone}</p>
          {orderType === "delivery" && <p className="review-line muted">{addressText}</p>}
          {instructions.trim() && <p className="review-line muted">Note: {instructions.trim()}</p>}
        </section>
        <section className="card" aria-label="Bill"><h2 className="card-title">Your order</h2><Bill /></section>
        <section className="card" aria-label="Payment method"><div className="review-head"><h2 className="card-title">Payment</h2><button type="button" className="text-link" onClick={() => setStep(1)}><Pencil size={14} aria-hidden="true" /> Edit</button></div><p className="review-line">{paymentMethod ? paymentCopy(paymentMethod, orderType).title : "—"}</p></section>
        {quoteError && <div className="error-box" role="alert">{quoteError}</div>}
        <p className="secure-note"><LockKeyhole size={13} aria-hidden="true" /> Your payment is secure.</p>
      </>}

      <div className="sticky-bar" aria-label="Total and next step">
        {submitError && <div className="error-box" role="alert">{submitError}</div>}
        <div className="sticky-bar-row">
          <div className="sticky-total"><small>{quote ? "Total" : "Estimated total"}</small><strong>{money(total)}</strong></div>
          <button type="submit" className="gold-button" aria-busy={busy}>{buttonLabel}</button>
        </div>
      </div>
    </form>
  </main>;
}
