import { afterEach, describe, expect, it, vi } from "vitest";
import { LocationError, accuracyInfo, directionsLink, getBestPosition, mapEmbedUrl, mapLink, pinOf } from "@/lib/geo";

type Step = { at: number; pos?: [number, number, number]; err?: number };

/** Fake navigator.geolocation that replays readings (lat, lng, accuracy) or errors at the given times. */
function fakeGps(steps: Step[]) {
  const clearWatch = vi.fn();
  const watchPosition = vi.fn((ok: (p: unknown) => void, bad: (e: unknown) => void) => {
    steps.forEach((s) => setTimeout(() => (s.pos ? ok({ coords: { latitude: s.pos[0], longitude: s.pos[1], accuracy: s.pos[2] } }) : bad({ code: s.err, message: "x" })), s.at));
    return 7;
  });
  vi.stubGlobal("navigator", { geolocation: { watchPosition, clearWatch } });
  return { watchPosition, clearWatch };
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("getBestPosition", () => {
  it("stops as soon as the fix is accurate and ignores the rough first reading", async () => {
    vi.useFakeTimers();
    const gps = fakeGps([{ at: 5, pos: [12.97, 77.59, 800] }, { at: 20, pos: [12.9716, 77.5946, 12.34] }]);
    const p = getBestPosition({ maxWaitMs: 2000 });
    await vi.advanceTimersByTimeAsync(25);
    await expect(p).resolves.toEqual({ latitude: 12.9716, longitude: 77.5946, accuracy_m: 12.3 });
    expect(gps.clearWatch).toHaveBeenCalledWith(7);
  });

  it("returns the most accurate reading when time runs out", async () => {
    vi.useFakeTimers();
    fakeGps([{ at: 5, pos: [1, 1, 300] }, { at: 15, pos: [2, 2, 90] }, { at: 25, pos: [3, 3, 150] }]);
    const progress: Array<number | null> = [];
    const p = getBestPosition({ maxWaitMs: 100, onProgress: (x) => progress.push(x.accuracy_m) });
    await vi.advanceTimersByTimeAsync(100);
    await expect(p).resolves.toMatchObject({ latitude: 2, accuracy_m: 90 });
    expect(progress).toEqual([300, 90]);
  });

  it("rejects right away when permission is denied", async () => {
    vi.useFakeTimers();
    fakeGps([{ at: 5, err: 1 }]);
    const assertion = expect(getBestPosition({ maxWaitMs: 2000 })).rejects.toMatchObject({ code: "denied" });
    await vi.advanceTimersByTimeAsync(10);
    await assertion;
  });

  it("times out with no fix, reports unavailable GPS, and survives a transient error", async () => {
    vi.useFakeTimers();
    fakeGps([]);
    let a = expect(getBestPosition({ maxWaitMs: 50 })).rejects.toMatchObject({ code: "timeout" });
    await vi.advanceTimersByTimeAsync(50); await a;
    fakeGps([{ at: 5, err: 2 }]);
    a = expect(getBestPosition({ maxWaitMs: 50 })).rejects.toMatchObject({ code: "unavailable" });
    await vi.advanceTimersByTimeAsync(50); await a;
    fakeGps([{ at: 5, err: 3 }, { at: 15, pos: [9, 9, 10] }]);
    const p = getBestPosition({ maxWaitMs: 500 });
    await vi.advanceTimersByTimeAsync(20);
    await expect(p).resolves.toMatchObject({ latitude: 9 });
  });

  it("explains when the browser has no geolocation", async () => {
    vi.stubGlobal("navigator", {});
    await expect(getBestPosition()).rejects.toBeInstanceOf(LocationError);
    await expect(getBestPosition()).rejects.toMatchObject({ code: "unsupported" });
  });
});

describe("location helpers", () => {
  it("labels accuracy honestly", () => {
    expect(accuracyInfo(8)).toMatchObject({ tone: "good", label: "Exact location (±8 m)" });
    expect(accuracyInfo(80).tone).toBe("ok");
    expect(accuracyInfo(250).tone).toBe("poor");
    expect(accuracyInfo(null).label).toBe("Pinned on map");
  });

  it("only trusts real coordinates", () => {
    expect(pinOf({ latitude: 12.9, longitude: 77.5, accuracy_m: 9 })).toEqual({ latitude: 12.9, longitude: 77.5, accuracy_m: 9 });
    for (const bad of [{ latitude: null, longitude: 77 }, { latitude: 95, longitude: 10 }, { latitude: "12", longitude: "77" }, undefined, null]) expect(pinOf(bad)).toBeNull();
  });

  it("builds map links from the exact pin", () => {
    const p = { latitude: 12.9716, longitude: 77.5946, accuracy_m: null };
    expect(mapLink(p)).toBe("https://www.google.com/maps/search/?api=1&query=12.971600,77.594600");
    expect(directionsLink(p)).toContain("destination=12.971600,77.594600");
    expect(mapEmbedUrl(p)).toContain("marker=12.971600%2C77.594600");
  });
});
