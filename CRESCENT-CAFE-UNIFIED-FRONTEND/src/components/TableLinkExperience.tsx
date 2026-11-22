"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { QrCode } from "lucide-react";
import { ApiError, messageOf } from "@/lib/api";
import { resolveTableQr, tableName } from "@/lib/qr";

/** Landing page for the printed table QR (`/t/{token}`): opens the table session, then sends the guest to the menu. */
export function TableLinkExperience({ token }: { token: string }) {
  const router = useRouter();
  const [state, setState] = useState<"working" | "pin" | "done" | "error">("working");
  const [message, setMessage] = useState("");
  const [pin, setPin] = useState("");
  const started = useRef(false);

  const connect = useCallback(async (withPin?: string) => {
    setState("working"); setMessage("");
    try {
      const result = await resolveTableQr(token, withPin);
      setMessage(`Connected to ${tableName(result.table)}.`);
      setState("done");
      setTimeout(() => router.replace("/menu"), 900);
    } catch (e) {
      if (e instanceof ApiError && e.code === "table_pin_required") { setState("pin"); setMessage(withPin ? "That PIN was not correct." : ""); return; }
      setMessage(messageOf(e)); setState("error");
    }
  }, [token, router]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void connect();
  }, [connect]);

  return (
    <main className="container" style={{ maxWidth: 460, paddingTop: 40 }}>
      <div className="panel" style={{ textAlign: "center", padding: 28 }}>
        <div className="scan-disc" style={{ margin: "0 auto 16px", width: 82, height: 82 }}><QrCode size={44} /></div>
        <h1 style={{ fontFamily: "Georgia,serif", margin: 0 }}>Your table</h1>
        {state === "working" && <p className="muted" role="status">Connecting you to your table…</p>}
        {state === "done" && <div className="success-box" role="status">{message} Opening the menu…</div>}
        {state === "error" && <>
          <div className="error-box" role="alert" style={{ margin: "14px 0" }}>{message}</div>
          <div className="action-row" style={{ justifyContent: "center" }}>
            <button className="outline-button" onClick={() => void connect()}>Try again</button>
            <Link href="/scan" className="text-link">Scan a different code</Link>
          </div>
        </>}
        {state === "pin" && <form onSubmit={(e) => { e.preventDefault(); void connect(pin.trim()); }} className="portal-list" style={{ textAlign: "left", marginTop: 14 }}>
          <p className="muted">This table needs a PIN. Ask the staff if you are not sure.</p>
          <div className="field"><label htmlFor="table-pin">Table PIN</label><input id="table-pin" value={pin} onChange={(e) => setPin(e.target.value)} autoComplete="off" inputMode="numeric" data-autofocus /></div>
          {message && <div className="error-box" role="alert">{message}</div>}
          <button className="gold-button" disabled={!pin.trim()}>Connect table</button>
        </form>}
      </div>
    </main>
  );
}
