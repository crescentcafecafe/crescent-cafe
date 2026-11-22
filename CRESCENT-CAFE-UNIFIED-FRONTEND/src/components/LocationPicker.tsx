"use client";
import { useEffect, useState } from "react";
import { ExternalLink, LocateFixed, MapPin, Search, X } from "lucide-react";
import { messageOf } from "@/lib/api";
import { MAX_ACCEPTED_ACCURACY_M, LocationError, accuracyInfo, getBestPosition, locationPermission, mapEmbedUrl, mapLink, reverseGeocode, searchPlaces } from "@/lib/geo";
import type { AddressParts, GeoPoint, PermissionState, PlaceResult } from "@/lib/geo";

export type PickedLocation = { point: GeoPoint; source: "gps" | "pin"; address: AddressParts | null };

/**
 * "Use my current location" (Swiggy / Zomato / Zepto style): asks the browser for permission, takes the best GPS fix,
 * shows how accurate it is with a map to confirm, and fills the address. If GPS is poor, the customer can search instead.
 */
export function LocationPicker({ point, source, onPick, onClear }: { point: GeoPoint | null; source: "gps" | "pin" | "manual"; onPick: (p: PickedLocation) => void; onClear: () => void }) {
  const [phase, setPhase] = useState<"idle" | "locating" | "error">("idle");
  const [progress, setProgress] = useState<GeoPoint | null>(null);
  const [error, setError] = useState("");
  const [permission, setPermission] = useState<PermissionState>("unknown");
  const [showMap, setShowMap] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<PlaceResult[] | null>(null);

  useEffect(() => { void locationPermission().then(setPermission); }, []);

  const locate = async () => {
    setPhase("locating"); setError(""); setProgress(null);
    try {
      const fix = await getBestPosition({ onProgress: setProgress });
      if ((fix.accuracy_m ?? 0) > MAX_ACCEPTED_ACCURACY_M) {
        setError(`We could only get an approximate location (±${Math.round(fix.accuracy_m ?? 0)} m). Go outdoors or near a window, turn on GPS and “Precise location”, then try again — or search your address below.`);
        setPhase("error");
        return;
      }
      const address = await reverseGeocode(fix);
      onPick({ point: fix, source: "gps", address: address ? { line1: address.line1, line2: address.line2, landmark: address.landmark, city: address.city, postal_code: address.postal_code } : null });
      setPhase("idle"); setShowMap(true); setResults(null);
    } catch (e) {
      setError(e instanceof LocationError ? e.message : messageOf(e));
      setPhase("error");
    } finally { void locationPermission().then(setPermission); }
  };

  const runSearch = async () => {
    if (query.trim().length < 3) { setError("Type at least 3 characters to search."); setPhase("error"); return; }
    setSearching(true); setError(""); setPhase("idle");
    try { setResults(await searchPlaces(query)); } catch (e) { setError(messageOf(e)); setPhase("error"); } finally { setSearching(false); }
  };

  const choose = (r: PlaceResult) => {
    onPick({ point: { latitude: r.latitude, longitude: r.longitude, accuracy_m: null }, source: "pin", address: { line1: r.line1, line2: r.line2, landmark: r.landmark, city: r.city, postal_code: r.postal_code } });
    setResults(null); setQuery(""); setShowMap(true);
  };

  const info = point ? accuracyInfo(source === "gps" ? point.accuracy_m : null) : null;
  const locating = phase === "locating";

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <button type="button" className="outline-button" onClick={() => void locate()} disabled={locating} style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
        <LocateFixed size={16} aria-hidden="true" /> {locating ? "Finding your exact location…" : point ? "Update my current location" : "Use my current location"}
      </button>

      {!point && !locating && permission !== "denied" && <small className="muted">Your browser will ask for permission. Your location is used only to fill in your delivery address and guide the rider to your door.</small>}
      {permission === "denied" && !locating && <div className="notice">Location is blocked for this site. Tap the lock icon next to the web address, open Site settings → Location → Allow, then press the button again.</div>}
      <div aria-live="polite">{locating && <small className="muted">Getting the best GPS signal{progress?.accuracy_m != null ? ` — currently ±${Math.round(progress.accuracy_m)} m` : ""}. Keep this page open for a few seconds…</small>}</div>
      {phase === "error" && error && <div className="error-box" role="alert">{error}</div>}

      {point && info && (
        <div className="notice" style={{ margin: 0, display: "grid", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <b><MapPin size={14} style={{ display: "inline" }} aria-hidden="true" /> {source === "pin" ? "Location pinned from search" : info.label}</b>
            <button type="button" className="small-button" onClick={() => { onClear(); setShowMap(false); }}><X size={12} aria-hidden="true" /> Remove pin</button>
          </div>
          {info.tone === "poor" && <span style={{ fontSize: 12 }}>This is not very accurate. Press “Update my current location” outdoors, or search below.</span>}
          <span style={{ fontSize: 12 }}>Check the address below and add your house / flat number so the rider reaches the right door.</span>
          <div className="action-row">
            <button type="button" className="small-button" onClick={() => setShowMap((v) => !v)}>{showMap ? "Hide map" : "Show on map"}</button>
            <a className="small-button" href={mapLink(point)} target="_blank" rel="noreferrer"><ExternalLink size={12} aria-hidden="true" /> Open in Maps</a>
          </div>
          {showMap && <iframe title="Delivery location on map" src={mapEmbedUrl(point)} loading="lazy" referrerPolicy="no-referrer" style={{ width: "100%", height: 200, border: 0, borderRadius: 12 }} />}
        </div>
      )}

      <details>
        <summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 700 }}>Can’t get GPS? Search your address instead</summary>
        <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
          <div style={{ display: "flex", gap: 8 }}>
            <input value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void runSearch(); } }} placeholder="Building, street or area" aria-label="Search your address" maxLength={120} />
            <button type="button" className="small-button" onClick={() => void runSearch()} disabled={searching}><Search size={12} aria-hidden="true" /> {searching ? "Searching…" : "Search"}</button>
          </div>
          {results && results.length === 0 && <small className="muted">No places found. Try the area or street name.</small>}
          {results?.map((r, i) => <button type="button" key={`${r.latitude}-${r.longitude}-${i}`} className="outline-button" style={{ textAlign: "left", fontSize: 13, borderRadius: 14 }} onClick={() => choose(r)}>{r.display_name}</button>)}
        </div>
      </details>
    </div>
  );
}
