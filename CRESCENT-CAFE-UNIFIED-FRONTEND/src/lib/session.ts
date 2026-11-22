import type { Role, Session } from "@/lib/types";

/**
 * Single owner of auth tokens in the browser. Nothing else reads or writes token storage directly,
 * so moving to httpOnly cookies later (needs a backend change) is a change to this file only.
 */
export const AUTH_UPDATED = "crescent:auth-updated";
export const AUTH_EXPIRED = "crescent:auth-expired";

const KEYS = { access: "cc_access_token", refresh: "cc_refresh_token", role: "cc_role", mustChange: "cc_must_change_password" } as const;

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type TokenSet = Pick<Session, "access_token" | "refresh_token" | "role">;

export function createSessionStore(getStorage: () => StorageLike | null, emit: (eventName: string) => void = () => undefined) {
  const read = (key: string) => { try { return getStorage()?.getItem(key) ?? null; } catch { return null; } };
  const write = (key: string, value: string) => { try { getStorage()?.setItem(key, value); } catch { /* storage may be blocked */ } };
  const remove = (key: string) => { try { getStorage()?.removeItem(key); } catch { /* storage may be blocked */ } };

  return {
    accessToken: () => read(KEYS.access),
    refreshToken: () => read(KEYS.refresh),
    role(): Role | null {
      const value = read(KEYS.role);
      return value === "customer" || value === "admin" || value === "rider" ? value : null;
    },
    mustChangePassword: () => read(KEYS.mustChange) === "true",
    /** Full login: stores tokens, role and the first-login password flag. */
    save(session: TokenSet & Pick<Session, "must_change_password">) {
      write(KEYS.access, session.access_token); write(KEYS.refresh, session.refresh_token); write(KEYS.role, session.role);
      write(KEYS.mustChange, session.must_change_password ? "true" : "false");
      emit(AUTH_UPDATED);
    },
    /** Token refresh: rotates tokens but keeps the password flag as it was. */
    saveTokens(tokens: TokenSet) {
      write(KEYS.access, tokens.access_token); write(KEYS.refresh, tokens.refresh_token); write(KEYS.role, tokens.role);
      emit(AUTH_UPDATED);
    },
    markPasswordChanged() { write(KEYS.mustChange, "false"); emit(AUTH_UPDATED); },
    clear(reason: "logout" | "expired" = "logout") {
      Object.values(KEYS).forEach(remove);
      emit(reason === "expired" ? AUTH_EXPIRED : AUTH_UPDATED);
    },
  };
}

/** The Android app adds "CrescentCafeApp/<version>" to the WebView user agent. Android may kill the app process at any time, which
 *  wipes sessionStorage and would sign staff out. Inside the app the session therefore lives in localStorage so it survives restarts.
 *  Browsers are unchanged (still sessionStorage). */
export const isAndroidApp = () => typeof navigator !== "undefined" && /CrescentCafeApp\//.test(navigator.userAgent);

export const session = createSessionStore(
  () => (typeof window === "undefined" ? null : isAndroidApp() ? window.localStorage : window.sessionStorage),
  (name) => { if (typeof window !== "undefined") window.dispatchEvent(new Event(name)); },
);
