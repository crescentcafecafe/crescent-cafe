"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, CheckCircle2, QrCode, WifiOff } from "lucide-react";
import { api, ApiError, idempotencyKey, messageOf } from "@/lib/api";
import { cleanPhone, money } from "@/lib/format";
import { isValidPhone } from "@/lib/validate";
import { extractQrToken, resolveTableQr, TABLE_SESSION_KEY, tableName, type TableResolveResult } from "@/lib/qr";
import type { MenuCategory, MenuItem } from "@/lib/types";

/**
 * Cafe counter / table kiosk. The camera scans table QR codes on its own, the live menu shows what is available right now,
 * and the order goes straight to the admin dashboard (pay at the counter). After each order it resets for the next guest.
 */
const MENU_CACHE = "cc_kiosk_menu";
const RESET_AFTER_MS = 15_000;

type Line = { key: string; item: MenuItem; quantity: number; variantId?: string; addonIds: string[] };
type Step = "scan" | "menu" | "done";

const priceOf = (l: Line) => (l.item.variants?.find((v) => v.id === l.variantId)?.price_paise ?? l.item.price_paise) + (l.item.addons ?? []).filter((a) => l.addonIds.includes(a.id)).reduce((s, a) => s + a.price_paise, 0);

function readCache(): MenuCategory[] | null {
  try { const raw = localStorage.getItem(MENU_CACHE); return raw ? (JSON.parse(raw) as MenuCategory[]) : null; } catch { return null; }
}

export function KioskExperience() {
  const [step, setStep] = useState<Step>("scan");
  const [table, setTable] = useState<TableResolveResult["table"]>();
  const [orderNumber, setOrderNumber] = useState("");
  const reset = useCallback(() => { try { sessionStorage.removeItem(TABLE_SESSION_KEY); } catch { /* ignore */ } setTable(undefined); setOrderNumber(""); setStep("scan"); }, []);

  return (
    <main className="kiosk">
      <header className="kiosk-head"><QrCode size={26} aria-hidden="true" /><b>Crescent Cafe</b><span className="muted">{step === "scan" ? "Scan your table QR to start" : table ? tableName(table) : ""}</span></header>
      {step === "scan" && <KioskScan onTable={(t) => { setTable(t); setStep("menu"); }} />}
      {step === "menu" && <KioskOrder table={table} onPlaced={(n) => { setOrderNumber(n); setStep("done"); }} onExpired={reset} onCancel={reset} />}
      {step === "done" && <KioskDone orderNumber={orderNumber} onDone={reset} />}
    </main>
  );
}

function KioskScan({ onTable }: { onTable: (t: TableResolveResult["table"]) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [message, setMessage] = useState("Starting camera…");
  const [pinFor, setPinFor] = useState<string | null>(null);
  const [pin, setPin] = useState(""); const [manual, setManual] = useState("");
  const locked = useRef(false);

  const connect = useCallback(async (raw: string, withPin?: string) => {
    if (locked.current) return;
    locked.current = true;
    try {
      const res = await resolveTableQr(raw, withPin);
      onTable(res.table);
    } catch (e) {
      if (e instanceof ApiError && e.code === "table_pin_required") { setPinFor(extractQrToken(raw)); setMessage(withPin ? "That PIN was not correct." : "This table needs a PIN."); }
      else setMessage(messageOf(e));
      setTimeout(() => { locked.current = false; }, 2500); // brief pause so one bad code is not retried 30 times a second
    }
  }, [onTable]);

  useEffect(() => {
    let stop: (() => void) | undefined; let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setMessage("This browser cannot use the camera. Type the code below."); return; }
      try {
        const { BrowserQRCodeReader } = await import("@zxing/browser");
        const controls = await new BrowserQRCodeReader().decodeFromVideoDevice(undefined, video.current!, (result) => { if (result) void connect(result.getText()); });
        if (cancelled) controls.stop(); else { stop = () => controls.stop(); setMessage("Hold your table QR code up to the camera."); }
      } catch (e) { setMessage(messageOf(e) || "Camera could not start. Allow camera access for this page."); }
    })();
    return () => { cancelled = true; stop?.(); };
  }, [connect]);

  return (
    <section className="kiosk-card">
      <div className="scanner-frame" style={{ maxWidth: 420 }}><video ref={video} muted playsInline aria-label="Camera scanning for table QR codes" /><div className="scanner-placeholder" style={{ pointerEvents: "none", opacity: 0.35 }}><Camera size={30} /></div></div>
      <p role="status" aria-live="polite" className="kiosk-msg">{message}</p>
      {pinFor && <form className="kiosk-inline" onSubmit={(e) => { e.preventDefault(); locked.current = false; void connect(pinFor, pin.trim()); }}>
        <input className="input" inputMode="numeric" autoComplete="off" placeholder="Table PIN" aria-label="Table PIN" value={pin} onChange={(e) => setPin(e.target.value)} /><button className="gold-button" disabled={!pin.trim()}>Connect</button></form>}
      <details><summary className="muted small-note">Camera not working? Enter the code by hand</summary>
        <form className="kiosk-inline" onSubmit={(e) => { e.preventDefault(); locked.current = false; void connect(manual); }}>
          <input className="input" placeholder="Table QR code or link" aria-label="Table QR code or link" value={manual} onChange={(e) => setManual(e.target.value)} /><button className="outline-button" disabled={manual.trim().length < 10}>Connect</button></form>
      </details>
    </section>
  );
}

function KioskOrder({ table, onPlaced, onExpired, onCancel }: { table: TableResolveResult["table"]; onPlaced: (n: string) => void; onExpired: () => void; onCancel: () => void }) {
  const [categories, setCategories] = useState<MenuCategory[]>(() => readCache() ?? []);
  const [stale, setStale] = useState(false);
  const [category, setCategory] = useState("All");
  const [lines, setLines] = useState<Line[]>([]);
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [online, setOnline] = useState(true);
  const idem = useRef(idempotencyKey());

  const loadMenu = useCallback(async () => {
    try {
      const r = await api<{ categories: MenuCategory[] }>("/menu");
      setCategories(r.categories || []); setStale(false);
      try { localStorage.setItem(MENU_CACHE, JSON.stringify(r.categories || [])); } catch { /* storage full or blocked */ }
    } catch { setStale(true); }
  }, []);
  useEffect(() => { void loadMenu(); const t = setInterval(() => void loadMenu(), 20_000); return () => clearInterval(t); }, [loadMenu]); // keeps "sold out" accurate
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync(); window.addEventListener("online", sync); window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync); window.removeEventListener("offline", sync); };
  }, []);
  // Idle guests are sent back to the scan screen so the next person starts clean.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const arm = () => { clearTimeout(timer); timer = setTimeout(onCancel, 5 * 60_000); };
    arm(); const evs = ["pointerdown", "keydown"] as const; evs.forEach((e) => window.addEventListener(e, arm));
    return () => { clearTimeout(timer); evs.forEach((e) => window.removeEventListener(e, arm)); };
  }, [onCancel]);

  const visible = useMemo(() => categories.filter((c) => category === "All" || c.id === category), [categories, category]);
  const total = lines.reduce((s, l) => s + priceOf(l) * l.quantity, 0);
  const add = (item: MenuItem, variantId?: string, addonIds: string[] = []) => setLines((prev) => {
    const key = `${item.id}|${variantId ?? ""}|${[...addonIds].sort().join(",")}`; const found = prev.find((l) => l.key === key);
    return found ? prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, l.quantity + 1) } : l)) : [...prev, { key, item, variantId, addonIds, quantity: 1 }];
  });
  const setQty = (key: string, q: number) => setLines((prev) => (q <= 0 ? prev.filter((l) => l.key !== key) : prev.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, q) } : l))));

  const place = async () => {
    setError("");
    if (!lines.length) { setError("Choose something from the menu first."); return; }
    if (!name.trim() || !isValidPhone(phone)) { setError("Please enter your name and a valid mobile number."); return; }
    const sessionToken = (() => { try { return sessionStorage.getItem(TABLE_SESSION_KEY); } catch { return null; } })();
    if (!sessionToken) { onExpired(); return; }
    setBusy(true);
    try {
      const res = await api<{ order: { order_number: string } }>("/orders", {
        method: "POST", headers: { "Idempotency-Key": idem.current },
        body: JSON.stringify({
          order_type: "dine_in", payment_method: "cash", source: "qr_web", table_session_token: sessionToken, customer_name: name.trim(), customer_phone: cleanPhone(phone),
          special_instructions: notes.trim() || undefined,
          items: lines.map((l) => ({ menu_item_id: l.item.id, quantity: l.quantity, ...(l.variantId ? { variant_id: l.variantId } : {}), addons: l.addonIds.map((id) => ({ addon_id: id, quantity: 1 })) })),
        }),
      });
      onPlaced(res.order.order_number);
    } catch (e) {
      if (e instanceof ApiError && (e.code?.startsWith("table_session") || e.code === "qr_invalid")) { onExpired(); return; }
      setError(messageOf(e));
    } finally { setBusy(false); }
  };

  return (
    <div className="kiosk-grid">
      <section className="kiosk-card">
        {(!online || stale) && <div className="notice" role="status"><WifiOff size={14} aria-hidden="true" /> {online ? "Cannot reach the cafe right now. Showing the last saved menu; availability may be out of date." : "No internet connection. You can browse, but orders cannot be sent until it is back."}</div>}
        <div className="chip-group" role="group" aria-label="Menu categories">
          {[{ id: "All", name: "All" }, ...categories].map((c) => <button key={c.id} className={`chip ${category === c.id ? "active" : ""}`} aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>{c.name}</button>)}
        </div>
        {visible.map((c) => <div key={c.id}><h3 className="kiosk-cat">{c.name}</h3>{c.items.map((i) => <KioskItem key={i.id} item={i} onAdd={add} />)}</div>)}
        {!categories.length && <p className="muted">The menu is loading…</p>}
      </section>
      <aside className="kiosk-card kiosk-cart">
        <h2 style={{ margin: 0 }}>Your order</h2>
        {lines.length ? <ul className="walkin-lines">{lines.map((l) => (
          <li key={l.key}><span><b>{l.item.name}</b>{l.variantId ? ` · ${l.item.variants?.find((v) => v.id === l.variantId)?.name}` : ""}</span>
            <span className="action-row"><button className="small-button" aria-label={`Fewer ${l.item.name}`} onClick={() => setQty(l.key, l.quantity - 1)}>−</button><b>{l.quantity}</b><button className="small-button" aria-label={`More ${l.item.name}`} onClick={() => setQty(l.key, l.quantity + 1)}>+</button></span></li>))}</ul> : <p className="muted">Tap Add on any dish.</p>}
        <div className="field"><label htmlFor="k-name">Your name</label><input id="k-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} autoComplete="off" /></div>
        <div className="field"><label htmlFor="k-phone">Mobile number</label><input id="k-phone" value={phone} inputMode="tel" onChange={(e) => setPhone(e.target.value)} autoComplete="off" /></div>
        <div className="field"><label htmlFor="k-notes">Anything we should know? (optional)</label><input id="k-notes" value={notes} maxLength={300} onChange={(e) => setNotes(e.target.value)} /></div>
        {error && <div className="error-box" role="alert">{error}</div>}
        <p className="muted small-note">Estimated {money(total)} before tax. You pay at the counter; the final bill is calculated when you order.</p>
        <button className="gold-button" disabled={busy || !lines.length || !online} onClick={() => void place()}>{busy ? "Sending to the kitchen…" : "Place order"}</button>
        <button className="outline-button" onClick={onCancel}>Start over</button>
      </aside>
    </div>
  );
}

function KioskItem({ item, onAdd }: { item: MenuItem; onAdd: (item: MenuItem, variantId?: string, addonIds?: string[]) => void }) {
  const variants = (item.variants ?? []).filter((v) => v.is_available && !v.is_archived);
  const addons = (item.addons ?? []).filter((a) => a.is_available && !a.is_archived);
  const [variantId, setVariantId] = useState(variants[0]?.id ?? ""); const [picked, setPicked] = useState<string[]>([]);
  const price = (variants.find((v) => v.id === variantId)?.price_paise ?? item.price_paise) + addons.filter((a) => picked.includes(a.id)).reduce((s, a) => s + a.price_paise, 0);
  return (
    <div className={`walkin-item ${item.is_available ? "" : "sold-out"}`}>
      <div><b>{item.name}</b> <small className="muted">{money(price)}</small>{!item.is_available && <span className="status-pill" style={{ marginLeft: 8 }}>Sold out</span>}
        {item.is_available && addons.length > 0 && <details><summary className="muted small-note">Extras</summary>{addons.map((a) => <label key={a.id} className="check-row"><input type="checkbox" checked={picked.includes(a.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))} /> {a.name} (+{money(a.price_paise)})</label>)}</details>}</div>
      <span className="action-row">
        {item.is_available && variants.length > 0 && <select aria-label={`Size for ${item.name}`} className="input" value={variantId} onChange={(e) => setVariantId(e.target.value)}>{variants.map((v) => <option key={v.id} value={v.id}>{v.name} · {money(v.price_paise)}</option>)}</select>}
        <button className="small-button primary" disabled={!item.is_available} onClick={() => { onAdd(item, variantId || undefined, picked); setPicked([]); }}>Add</button>
      </span>
    </div>
  );
}

function KioskDone({ orderNumber, onDone }: { orderNumber: string; onDone: () => void }) {
  const [left, setLeft] = useState(RESET_AFTER_MS / 1000);
  useEffect(() => { const t = setInterval(() => setLeft((s) => s - 1), 1000); return () => clearInterval(t); }, []);
  useEffect(() => { if (left <= 0) onDone(); }, [left, onDone]);
  return (
    <section className="kiosk-card" style={{ textAlign: "center" }}>
      <CheckCircle2 size={56} color="#2f9e5b" aria-hidden="true" />
      <h1 style={{ fontFamily: "Georgia,serif" }}>Order sent to the kitchen</h1>
      <p style={{ fontSize: 22 }}>Your order number is <b>{orderNumber}</b></p>
      <p className="muted">Please pay at the counter. We will bring your food to your table.</p>
      <button className="gold-button" onClick={onDone}>Done ({left}s)</button>
    </section>
  );
}
