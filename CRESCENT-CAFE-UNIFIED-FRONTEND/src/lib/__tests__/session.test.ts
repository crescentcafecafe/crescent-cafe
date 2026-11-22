import { describe, expect, it } from "vitest";
import { AUTH_EXPIRED, AUTH_UPDATED, createSessionStore } from "@/lib/session";

function fakeStore() {
  const data = new Map<string, string>(); const events: string[] = [];
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
  return { data, events, store: createSessionStore(() => storage, (e) => events.push(e)) };
}

describe("session store", () => {
  it("saves a login and reads it back", () => {
    const { store, events } = fakeStore();
    store.save({ access_token: "a1", refresh_token: "r1", role: "admin", must_change_password: false });
    expect(store.accessToken()).toBe("a1"); expect(store.refreshToken()).toBe("r1");
    expect(store.role()).toBe("admin"); expect(store.mustChangePassword()).toBe(false);
    expect(events).toEqual([AUTH_UPDATED]);
  });
  it("keeps the first-login password flag when tokens are refreshed", () => {
    const { store } = fakeStore();
    store.save({ access_token: "a1", refresh_token: "r1", role: "rider", must_change_password: true });
    store.saveTokens({ access_token: "a2", refresh_token: "r2", role: "rider" });
    expect(store.accessToken()).toBe("a2"); expect(store.mustChangePassword()).toBe(true);
    store.markPasswordChanged(); expect(store.mustChangePassword()).toBe(false);
  });
  it("ignores an unknown role value", () => {
    const { store, data } = fakeStore(); data.set("cc_role", "superuser");
    expect(store.role()).toBeNull();
  });
  it("clears everything and tells listeners why", () => {
    const { store, events, data } = fakeStore();
    store.save({ access_token: "a", refresh_token: "r", role: "customer", must_change_password: false });
    store.clear("expired"); store.clear("logout");
    expect(data.size).toBe(0); expect(events.slice(1)).toEqual([AUTH_EXPIRED, AUTH_UPDATED]);
  });
  it("works (as signed-out) when storage is unavailable or throws", () => {
    const none = createSessionStore(() => null);
    expect(none.accessToken()).toBeNull(); expect(() => none.save({ access_token: "a", refresh_token: "r", role: "admin", must_change_password: false })).not.toThrow();
    const throwing = createSessionStore(() => ({ getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); }, removeItem: () => { throw new Error("blocked"); } }));
    expect(throwing.role()).toBeNull(); expect(() => throwing.clear()).not.toThrow();
  });
});

describe("android app session storage", () => {
  it("detects the Android WebView user agent marker", async () => {
    const { isAndroidApp } = await import("../session");
    const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Mozilla/5.0 (Linux; Android 14) CrescentCafeApp/1.0.0" }, configurable: true });
    expect(isAndroidApp()).toBe(true);
    Object.defineProperty(globalThis, "navigator", { value: { userAgent: "Mozilla/5.0 Chrome/120" }, configurable: true });
    expect(isAndroidApp()).toBe(false);
    if (original) Object.defineProperty(globalThis, "navigator", original);
  });
});
