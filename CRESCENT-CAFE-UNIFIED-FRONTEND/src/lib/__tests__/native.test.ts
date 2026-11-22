import { describe, expect, it, vi, afterEach } from "vitest";
import { isAndroidApp, NATIVE_GOOGLE_URL, registerNativeGoogle } from "@/lib/native";

describe("isAndroidApp", () => {
  it("detects the app marker added by the Android WebView", () => {
    expect(isAndroidApp("Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36 CrescentCafeApp/1.0.0-debug")).toBe(true);
  });
  it("is false for normal browsers and an empty user agent", () => {
    expect(isAndroidApp("Mozilla/5.0 (Linux; Android 14) Chrome/126 Mobile Safari/537.36")).toBe(false);
    expect(isAndroidApp("")).toBe(false);
  });
  it("is not fooled by lookalikes", () => {
    expect(isAndroidApp("XCrescentCafeApp/1.0")).toBe(false);
    expect(isAndroidApp("CrescentCafeApp")).toBe(false);
  });
  it("uses the scheme the app intercepts", () => { expect(NATIVE_GOOGLE_URL).toBe("crescentcafe://google-signin"); });
});

describe("registerNativeGoogle", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("installs and removes window.__crescentGoogle", () => {
    const fake: { __crescentGoogle?: unknown } = {};
    vi.stubGlobal("window", fake);
    const bridge = { ok: vi.fn(), fail: vi.fn() };
    const off = registerNativeGoogle(bridge);
    expect(fake.__crescentGoogle).toBe(bridge);
    off();
    expect(fake.__crescentGoogle).toBeUndefined();
  });
  it("does not remove a newer bridge when an old cleanup runs", () => {
    const fake: { __crescentGoogle?: unknown } = {};
    vi.stubGlobal("window", fake);
    const a = { ok: vi.fn(), fail: vi.fn() }; const b = { ok: vi.fn(), fail: vi.fn() };
    const offA = registerNativeGoogle(a); registerNativeGoogle(b); offA();
    expect(fake.__crescentGoogle).toBe(b);
  });
});

describe("saveFileInApp", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  it("returns false in a normal browser so the usual download is used", async () => {
    const { saveFileInApp } = await import("@/lib/native");
    vi.stubGlobal("window", {});
    expect(await saveFileInApp(new Blob(["x"]), "a.pdf")).toBe(false);
  });
  it("builds the message the app expects", async () => {
    const { nativeFileMessage } = await import("@/lib/native");
    expect(JSON.parse(nativeFileMessage("a.csv", "text/csv", "eA=="))).toEqual({ name: "a.csv", mime: "text/csv", data: "eA==" });
  });
});
