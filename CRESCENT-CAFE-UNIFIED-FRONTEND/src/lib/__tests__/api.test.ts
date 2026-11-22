import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function stubBrowser(tokens: { access?: string; refresh?: string } = {}) {
  const data = new Map<string, string>();
  if (tokens.access) data.set("cc_access_token", tokens.access);
  if (tokens.refresh) data.set("cc_refresh_token", tokens.refresh);
  const events: string[] = [];
  vi.stubGlobal("window", {
    sessionStorage: { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) },
    dispatchEvent: (e: Event) => { events.push(e.type); return true; },
  });
  return { data, events };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

beforeEach(() => { vi.resetModules(); });
afterEach(() => { vi.unstubAllGlobals(); });

describe("api client", () => {
  it("maps backend error payloads to ApiError", async () => {
    stubBrowser();
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: { code: "out_of_stock", message: "Sold out" } }, 409)));
    const { api, ApiError } = await import("@/lib/api");
    const error = await api("/orders").catch((e) => e);
    expect(error).toBeInstanceOf(ApiError); expect(error).toMatchObject({ status: 409, code: "out_of_stock", message: "Sold out" });
  });
  it("turns a network failure into a readable error", async () => {
    stubBrowser();
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    const { api } = await import("@/lib/api");
    await expect(api("/menu")).rejects.toMatchObject({ code: "network", status: 0 });
  });
  it("sends branch and bearer headers", async () => {
    stubBrowser({ access: "tok" });
    const fetchMock = vi.fn(async () => json({ ok: true })); vi.stubGlobal("fetch", fetchMock);
    const { api } = await import("@/lib/api");
    await api("/menu");
    const headers = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer tok"); expect(headers.get("X-Branch-Code")).toBe("main");
  });
  it("refreshes once even when several requests hit 401 together, then retries each", async () => {
    const { data } = stubBrowser({ access: "old", refresh: "r-old" });
    let refreshCalls = 0;
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith("/auth/refresh")) { refreshCalls += 1; await new Promise((r) => setTimeout(r, 10)); return json({ access_token: "new", refresh_token: "r-new", role: "admin" }); }
      const auth = (init.headers as Headers).get("Authorization");
      return auth === "Bearer new" ? json({ ok: true }) : json({ detail: "expired" }, 401);
    }));
    const { api } = await import("@/lib/api");
    const results = await Promise.all([api("/a"), api("/b"), api("/c")]);
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(refreshCalls).toBe(1); expect(data.get("cc_access_token")).toBe("new"); expect(data.get("cc_refresh_token")).toBe("r-new");
  });
  it("clears the session and reports expiry when refresh fails", async () => {
    const { data, events } = stubBrowser({ access: "old", refresh: "bad" });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (url.endsWith("/auth/refresh") ? json({ detail: "no" }, 401) : json({ detail: "expired" }, 401))));
    const { api } = await import("@/lib/api");
    await expect(api("/orders")).rejects.toMatchObject({ status: 401 });
    expect(data.size).toBe(0); expect(events).toContain("crescent:auth-expired");
  });
});
