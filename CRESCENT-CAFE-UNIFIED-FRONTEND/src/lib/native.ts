/**
 * Helpers for running inside the Crescent Cafe Android app (a WebView).
 * Google blocks its own sign-in page inside WebViews, so the app does the Google step natively
 * and hands the resulting ID token back to this page through window.__crescentGoogle.
 */

/** Navigating here is intercepted by the Android app and opens the native Google account picker. */
export const NATIVE_GOOGLE_URL = "crescentcafe://google-signin";

/** The Android app appends "CrescentCafeApp/<version>" to the WebView user agent. */
export function isAndroidApp(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent): boolean {
  return /\bCrescentCafeApp\/[\w.-]+/.test(ua);
}

/** Callbacks the Android app invokes after the native Google flow. */
export interface NativeGoogleBridge {
  ok: (idToken: string) => void;
  fail: (message: string) => void;
}

/** Message channel the Android app adds for the cafe's own origin only (androidx.webkit WebMessageListener). */
export interface NativeFileChannel { postMessage: (message: string) => void }

declare global {
  interface Window { __crescentGoogle?: NativeGoogleBridge; CrescentFiles?: NativeFileChannel }
}

/** Registers the callbacks the app calls. Returns a function that removes them again. */
export function registerNativeGoogle(bridge: NativeGoogleBridge): () => void {
  if (typeof window === "undefined") return () => {};
  window.__crescentGoogle = bridge;
  return () => { if (window.__crescentGoogle === bridge) delete window.__crescentGoogle; };
}

/** Asks the app to start native Google sign-in. */
export function startNativeGoogle(): void {
  if (typeof window !== "undefined") window.location.href = NATIVE_GOOGLE_URL;
}

/** Largest file the app accepts from the page (base64 is ~4/3 of this). Matches FileSaver.kt. */
export const NATIVE_FILE_MAX_BYTES = 15 * 1024 * 1024;

/** Builds the message FileSaver.kt expects. Exported so it can be tested. */
export function nativeFileMessage(filename: string, mime: string, base64: string): string {
  return JSON.stringify({ name: filename, mime, data: base64 });
}

/**
 * Inside the Android app a blob: download cannot be handed to the system downloader, so the bytes go to the app,
 * which saves them in Downloads. Returns true when the app took the file, false when the caller should use the normal browser download.
 */
export async function saveFileInApp(blob: Blob, filename: string): Promise<boolean> {
  if (typeof window === "undefined" || !window.CrescentFiles || blob.size > NATIVE_FILE_MAX_BYTES) return false;
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const base64 = dataUrl.slice(dataUrl.indexOf(",") + 1);
  window.CrescentFiles.postMessage(nativeFileMessage(filename, blob.type || "application/octet-stream", base64));
  return true;
}
