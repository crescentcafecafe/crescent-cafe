import { api } from "@/lib/api";

/** A point on the map. `accuracy_m` is the GPS error radius in metres (null when the pin was searched or is unknown). */
export type GeoPoint = { latitude: number; longitude: number; accuracy_m: number | null };
/** gps = taken from the device, pin = searched / placed on the map, manual = address typed with no coordinates. */
export type LocationSource = "gps" | "pin" | "manual";
export type AddressParts = { line1: string; line2: string; landmark: string; city: string; postal_code: string };
export type ReverseResult = AddressParts & { found: boolean; latitude: number; longitude: number; display_name?: string };
export type PlaceResult = AddressParts & { latitude: number; longitude: number; display_name: string };
export type PermissionState = "granted" | "denied" | "prompt" | "unsupported" | "unknown";

/** A fix worse than this is refused: a wrong pin sends the rider to the wrong street and breaks the "rider is nearby" alert. */
export const MAX_ACCEPTED_ACCURACY_M = 500;
/** Stop waiting for a better fix once the phone reports this accuracy or better. */
export const GOOD_ENOUGH_ACCURACY_M = 25;

export class LocationError extends Error {
  constructor(public code: "denied" | "unavailable" | "timeout" | "unsupported" | "insecure", message: string) {
    super(message);
    this.name = "LocationError";
  }
}

export function geolocationSupported() { return typeof navigator !== "undefined" && "geolocation" in navigator && !!navigator.geolocation; }

/** Current browser permission for location, without triggering the prompt. */
export async function locationPermission(): Promise<PermissionState> {
  if (!geolocationSupported()) return "unsupported";
  try {
    const status = await navigator.permissions?.query({ name: "geolocation" as PermissionName });
    return status ? (status.state as PermissionState) : "unknown";
  } catch { return "unknown"; } // older Safari has no Permissions API for geolocation
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Asks for permission (the browser shows its own prompt on first use) and returns the BEST fix it can get.
 * A single getCurrentPosition() often returns a quick, rough Wi-Fi/cell position first; this keeps listening with
 * high accuracy and stops as soon as the fix is good (<= targetAccuracyM) or the time limit is reached, returning
 * the most accurate reading seen. This is the same idea food-delivery apps use before they drop the pin.
 */
export function getBestPosition(opts: { targetAccuracyM?: number; maxWaitMs?: number; onProgress?: (p: GeoPoint) => void } = {}): Promise<GeoPoint> {
  const target = opts.targetAccuracyM ?? GOOD_ENOUGH_ACCURACY_M;
  const maxWait = opts.maxWaitMs ?? 15_000;
  return new Promise<GeoPoint>((resolve, reject) => {
    if (!geolocationSupported()) { reject(new LocationError("unsupported", "This browser cannot share your location. Search your address instead.")); return; }
    if (typeof window !== "undefined" && window.isSecureContext === false) { reject(new LocationError("insecure", "Location only works on a secure (https) page.")); return; }
    let best: GeoPoint | null = null;
    let lastCode = 0;
    let done = false;
    let watchId: number | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      fn();
    };
    timer = setTimeout(() => finish(() => {
      if (best) resolve(best);
      else if (lastCode === 2) reject(new LocationError("unavailable", "Your device could not find its position. Turn on GPS / location services and try again."));
      else reject(new LocationError("timeout", "We could not get your location. Please make sure Location (GPS) is switched ON in your phone's quick settings, then try again. If it is already on, move near a window or outdoors."));
    }), maxWait);
    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const accuracy = Number.isFinite(pos.coords.accuracy) ? round1(pos.coords.accuracy) : null;
        const point: GeoPoint = { latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy_m: accuracy };
        if (!best || (point.accuracy_m ?? Infinity) < (best.accuracy_m ?? Infinity)) { best = point; opts.onProgress?.(point); }
        if ((best.accuracy_m ?? Infinity) <= target) { const chosen = best; finish(() => resolve(chosen)); }
      },
      (err) => {
        lastCode = err.code;
        if (err.code === 1) finish(() => reject(new LocationError("denied", "Location permission is blocked. Allow location for this site in your browser settings, then try again.")));
        // code 2 (unavailable) / 3 (timeout) can be momentary: keep listening until the overall time limit
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: maxWait },
    );
  });
}

export function accuracyInfo(accuracyM: number | null | undefined): { label: string; tone: "good" | "ok" | "poor" } {
  if (accuracyM == null) return { label: "Pinned on map", tone: "ok" };
  const m = Math.round(accuracyM);
  if (accuracyM <= 20) return { label: `Exact location (±${m} m)`, tone: "good" };
  if (accuracyM <= 50) return { label: `Very accurate (±${m} m)`, tone: "good" };
  if (accuracyM <= 100) return { label: `Good (±${m} m)`, tone: "ok" };
  return { label: `Approximate (±${m} m)`, tone: "poor" };
}

/** Valid coordinates from an address-like object (order delivery address, saved address), or null. */
export function pinOf(addr: { latitude?: unknown; longitude?: unknown; accuracy_m?: unknown } | null | undefined): GeoPoint | null {
  if (!addr) return null;
  const lat = typeof addr.latitude === "number" ? addr.latitude : NaN;
  const lng = typeof addr.longitude === "number" ? addr.longitude : NaN;
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { latitude: lat, longitude: lng, accuracy_m: typeof addr.accuracy_m === "number" ? addr.accuracy_m : null };
}

const coord = (n: number) => n.toFixed(6);
export const mapLink = (p: GeoPoint) => `https://www.google.com/maps/search/?api=1&query=${coord(p.latitude)},${coord(p.longitude)}`;
export const directionsLink = (p: GeoPoint) => `https://www.google.com/maps/dir/?api=1&destination=${coord(p.latitude)},${coord(p.longitude)}`;
/** OpenStreetMap embed with a marker (no API key, no extra library). */
export function mapEmbedUrl(p: GeoPoint, span = 0.003) {
  const bbox = [p.longitude - span, p.latitude - span, p.longitude + span, p.latitude + span].map(coord).join("%2C");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${coord(p.latitude)}%2C${coord(p.longitude)}`;
}

/** GPS point -> street address via the backend. Returns null when no address text is available (the pin still works). */
export async function reverseGeocode(p: GeoPoint): Promise<ReverseResult | null> {
  try {
    const r = await api<ReverseResult>(`/geo/reverse?lat=${p.latitude}&lng=${p.longitude}`);
    return r.found ? r : null;
  } catch { return null; }
}

export async function searchPlaces(query: string): Promise<PlaceResult[]> {
  const r = await api<{ results: PlaceResult[] }>(`/geo/search?q=${encodeURIComponent(query.trim())}`);
  return r.results ?? [];
}
