import { api } from "@/lib/api";

export const TABLE_SESSION_KEY = "cc_table_session_token";

/**
 * Pulls the table token out of whatever a QR code contains. The backend prints
 * `{QR_SITE_URL}/t/{token}`; older or custom codes may use `?token=` / `?qr_token=`, or hold the bare token.
 */
export function extractQrToken(text: string): string {
  const raw = (text ?? "").trim();
  try {
    const url = new URL(raw);
    const query = url.searchParams.get("token") || url.searchParams.get("qr_token");
    if (query) return query;
    const match = url.pathname.match(/\/t\/([^/]+)/);
    if (match) return decodeURIComponent(match[1]);
  } catch { /* not a URL: it may be a bare token */ }
  const loose = raw.match(/\/t\/([A-Za-z0-9_-]{10,})/);
  return loose ? loose[1] : raw;
}

export type TableResolveResult = {
  table_session_token: string;
  expires_in: number;
  table?: { id?: string; number: string; label?: string | null; area?: string | null };
};

/** Exchanges a scanned table token for a short-lived table session and keeps it for this browser tab. */
export async function resolveTableQr(rawToken: string, pin?: string): Promise<TableResolveResult> {
  const result = await api<TableResolveResult>("/qr/resolve", {
    method: "POST",
    body: JSON.stringify({ token: extractQrToken(rawToken), ...(pin ? { pin } : {}) }),
  });
  if (!result.table_session_token) throw new Error("The server did not return a table session token.");
  try { sessionStorage.setItem(TABLE_SESSION_KEY, result.table_session_token); } catch { /* storage may be disabled */ }
  return result;
}

export function tableName(table?: TableResolveResult["table"]): string {
  if (!table) return "your table";
  return table.label ? `${table.label} (Table ${table.number})` : `Table ${table.number}`;
}
