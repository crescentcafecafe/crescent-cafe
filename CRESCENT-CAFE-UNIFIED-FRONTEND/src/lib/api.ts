import type { ApiErrorPayload } from "@/lib/types";
import { session } from "@/lib/session";
import { saveFileInApp } from "@/lib/native";

export { money, formatDate } from "@/lib/format";

const API_ROOT = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");
const BRANCH_CODE = process.env.NEXT_PUBLIC_BRANCH_CODE || "main";
const DEFAULT_TIMEOUT_MS = 30_000;
const UPLOAD_TIMEOUT_MS = 120_000;

type ApiOptions = RequestInit & { guestToken?: string; retryAuth?: boolean; timeoutMs?: number };

export class ApiError extends Error {
  status: number;
  code?: string;
  details?: unknown;
  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message); this.name = "ApiError"; this.status = status; this.code = code; this.details = details;
  }
}

/**
 * One refresh at a time. Refresh tokens rotate, so two parallel refreshes would make the second
 * one fail and log the person out. Every caller that hits a 401 shares the same in-flight promise.
 */
let refreshing: Promise<boolean> | null = null;

async function doRefresh(): Promise<boolean> {
  const refresh = session.refreshToken();
  if (!refresh) return false;
  try {
    const response = await fetch(`${API_ROOT}/api/v1/auth/refresh`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Branch-Code": BRANCH_CODE },
      body: JSON.stringify({ refresh_token: refresh }), cache: "no-store",
    });
    if (!response.ok) throw new Error("Refresh failed");
    const data = await response.json();
    session.saveTokens({ access_token: data.access_token, refresh_token: data.refresh_token, role: data.role });
    return true;
  } catch {
    session.clear("expired");
    return false;
  }
}

function refreshAccessToken(): Promise<boolean> {
  if (!refreshing) refreshing = doRefresh().finally(() => { refreshing = null; });
  return refreshing;
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(ms) : undefined;
}

export async function api<T = unknown>(path: string, options: ApiOptions = {}): Promise<T> {
  const { guestToken, retryAuth = true, timeoutMs, ...init } = options;
  const headers = new Headers(init.headers || {});
  headers.set("X-Branch-Code", BRANCH_CODE);
  const token = session.accessToken();
  if (token && !headers.has("Authorization")) headers.set("Authorization", `Bearer ${token}`);
  if (guestToken) headers.set("X-Guest-Token", guestToken);
  const isUpload = init.body instanceof FormData;
  if (init.body && !isUpload && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const url = path.startsWith("http") ? path : `${API_ROOT}/api/v1${path.startsWith("/") ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetch(url, { ...init, headers, cache: "no-store", signal: init.signal ?? timeoutSignal(timeoutMs ?? (isUpload ? UPLOAD_TIMEOUT_MS : DEFAULT_TIMEOUT_MS)) });
  } catch (e) {
    const name = e instanceof Error ? e.name : "";
    if (name === "TimeoutError" || name === "AbortError") throw new ApiError("The server took too long to respond. Please try again.", 0, "timeout");
    throw new ApiError("Cannot reach the server. Check your internet connection and try again.", 0, "network");
  }

  if (response.status === 401 && retryAuth && path !== "/auth/refresh" && await refreshAccessToken()) {
    return api<T>(path, { ...options, retryAuth: false });
  }
  if (!response.ok) {
    let payload: ApiErrorPayload = {};
    try { payload = await response.json(); } catch { /* response may not be JSON */ }
    throw new ApiError(payload.error?.message || payload.detail || `Request failed (${response.status})`, response.status, payload.error?.code, payload.error?.details);
  }
  if (response.status === 204) return undefined as T;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) return response.json() as Promise<T>;
  return (await response.blob()) as T;
}

/** Fetches a file through the authenticated client and hands it to the browser as a download. */
export async function downloadFile(path: string, filename: string) {
  const blob = await api<Blob>(path);
  downloadBlob(blob, filename);
}

export async function downloadBlob(blob: Blob, filename: string) {
  // Android app: blob: links cannot be downloaded by the WebView, so the app saves the file itself.
  try { if (await saveFileInApp(blob, filename)) return; } catch { /* fall back to the normal download */ }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function apiBaseUrl() { return API_ROOT; }
export function wsUrl(accessToken: string) {
  const url = new URL(API_ROOT);
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  url.pathname = "/api/v1/ws";
  url.searchParams.set("token", accessToken);
  return url.toString();
}
export function messageOf(error: unknown) { return error instanceof Error ? error.message : "Something went wrong. Please try again."; }
export function idempotencyKey() { return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`; }
