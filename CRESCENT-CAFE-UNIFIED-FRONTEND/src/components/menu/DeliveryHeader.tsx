"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronDown, Clock, MapPin, Store } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { ASSETS } from "@/lib/assets";
import type { SavedAddress } from "@/lib/models";
import type { Eta } from "@/lib/eta";
import { fromSaved, readDeliverTo, shortLabel, writeDeliverTo } from "@/lib/deliver-to";
import type { DeliverTo } from "@/lib/deliver-to";
import { HeaderMenu } from "@/components/Brand";
import { LocationPicker } from "@/components/LocationPicker";
import type { PickedLocation } from "@/components/LocationPicker";
import { Sheet } from "@/components/ui/Sheet";
import { SafeImage } from "@/components/ui/SafeImage";
import { TextField } from "@/components/ui/Field";
import type { GeoPoint } from "@/lib/geo";

/**
 * Top of Home and Menu: "Deliver to <address>" with an estimated time, like a food-delivery app.
 * The choice is kept for the session and checkout starts from it.
 */
export function DeliveryHeader({ eta, deliveryEnabled }: { eta: Eta | null; deliveryEnabled: boolean }) {
  const { role } = useAuth();
  const [chosen, setChosen] = useState<DeliverTo | null>(null);
  const [saved, setSaved] = useState<SavedAddress[]>([]);
  const [open, setOpen] = useState(false);
  const [line1, setLine1] = useState(""); const [postal, setPostal] = useState(""); const [city, setCity] = useState("");
  const [geo, setGeo] = useState<{ point: GeoPoint; source: "gps" | "pin" } | null>(null);
  const [errors, setErrors] = useState<{ line1?: string; postal?: string }>({});

  useEffect(() => { setChosen(readDeliverTo()); }, []);
  useEffect(() => {
    if (role !== "customer") return;
    api<SavedAddress[]>("/customers/me/addresses").then((rows) => {
      setSaved(rows);
      if (!readDeliverTo() && rows.length) { const d = fromSaved(rows.find((a) => a.is_default) ?? rows[0]); writeDeliverTo(d); setChosen(d); }
    }).catch(() => setSaved([]));
  }, [role]);

  const choose = (d: DeliverTo) => { writeDeliverTo(d); setChosen(d); setOpen(false); };
  const applyPicked = (p: PickedLocation) => { setGeo({ point: p.point, source: p.source }); if (p.address) { setLine1(p.address.line1 || ""); setPostal(p.address.postal_code || ""); setCity(p.address.city || ""); } };
  const useTyped = () => {
    const e: { line1?: string; postal?: string } = {};
    if (line1.trim().length < 3) e.line1 = "Enter your house or flat number and street.";
    if (postal.trim().length < 3) e.postal = "Enter your PIN code.";
    setErrors(e); if (e.line1 || e.postal) return;
    choose({ label: "Delivery address", line1: line1.trim(), city: city.trim() || undefined, postal_code: postal.trim(), latitude: geo?.point.latitude, longitude: geo?.point.longitude, source: geo?.source ?? "manual" });
  };

  return <header className="deliver-bar">
    <Link href="/" className="deliver-logo" aria-label="Crescent Cafe home"><SafeImage src={ASSETS.logo} alt="" width={44} height={46} priority /></Link>
    {deliveryEnabled
      ? <button type="button" className="deliver-where" onClick={() => setOpen(true)} aria-haspopup="dialog"><small>Deliver to</small><span><MapPin size={16} aria-hidden="true" /><b>{chosen ? shortLabel(chosen) : "Set your delivery location"}</b><ChevronDown size={16} aria-hidden="true" /></span></button>
      : <div className="deliver-where static"><small>Ordering</small><span><Store size={16} aria-hidden="true" /><b>Pickup only</b></span></div>}
    {eta && <span className="eta-chip" title="Estimated time. It depends on how busy the kitchen is."><Clock size={14} aria-hidden="true" /> About {eta.label}</span>}
    <HeaderMenu />

    <Sheet open={open} title="Where should we deliver?" onClose={() => setOpen(false)} wide>
      {saved.length > 0 && <div className="address-chips" role="radiogroup" aria-label="Saved addresses">
        {saved.map((a) => <button key={a.id} type="button" role="radio" aria-checked={chosen?.id === a.id} className={`choice-card${chosen?.id === a.id ? " active" : ""}`} onClick={() => choose(fromSaved(a))}><b>{a.label[0].toUpperCase() + a.label.slice(1)}</b><span>{[a.line1, a.city, a.postal_code].filter(Boolean).join(", ")}</span></button>)}
      </div>}
      <h3 className="sheet-subtitle">{saved.length ? "Or use another address" : "Use your location or type an address"}</h3>
      <LocationPicker point={geo?.point ?? null} source={geo?.source ?? "manual"} onPick={applyPicked} onClear={() => setGeo(null)} />
      <div className="form-grid" style={{ marginTop: 12 }}>
        <div className="full"><TextField id="dh-line1" label="House / flat and street" value={line1} onChange={(e) => { setLine1(e.target.value); setErrors((p) => ({ ...p, line1: undefined })); }} autoComplete="address-line1" error={errors.line1} /></div>
        <TextField id="dh-postal" label="PIN code" value={postal} onChange={(e) => { setPostal(e.target.value); setErrors((p) => ({ ...p, postal: undefined })); }} inputMode="numeric" autoComplete="postal-code" error={errors.postal} />
        <TextField id="dh-city" label="City" optional value={city} onChange={(e) => setCity(e.target.value)} />
      </div>
      <button type="button" className="gold-button" style={{ width: "100%", marginTop: 14 }} onClick={useTyped}>Use this address</button>
    </Sheet>
  </header>;
}
