"use client";
import { useEffect, useState } from "react";
import { api, messageOf } from "@/lib/api";
import { useApi } from "@/lib/use-api";

/** Customers can turn offers and announcements off (or back on) at any time. Order, payment and delivery alerts are not affected. */
export function PromoToggle() {
  const me = useApi<{ marketing_opt_in?: boolean }>("/customers/me");
  const initial = me.data?.marketing_opt_in ?? false;
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => setOn(initial), [initial]);
  const change = async (next: boolean) => {
    setBusy(true); setMsg(""); const before = on; setOn(next);
    try { await api("/customers/me", { method: "PATCH", body: JSON.stringify({ marketing_opt_in: next }) }); setMsg(next ? "Offers turned on." : "Offers turned off."); }
    catch (e) { setOn(before); setMsg(messageOf(e)); } finally { setBusy(false); }
  };
  return <div className="portal-list">
    <label className="check-line"><input type="checkbox" checked={on} disabled={busy} onChange={(e) => void change(e.target.checked)} /> Send me offers and announcements</label>
    <small className="field-hint">Turn this off to stop promotional messages. You will still get updates about your orders, payments and deliveries.</small>
    {msg && <small className="field-ok" role="status">{msg}</small>}
  </div>;
}
