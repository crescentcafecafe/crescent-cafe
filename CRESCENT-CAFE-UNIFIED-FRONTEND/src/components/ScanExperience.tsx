"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Camera, QrCode, Square } from "lucide-react";
import { messageOf } from "@/lib/api";
import { extractQrToken as extractToken, resolveTableQr, tableName } from "@/lib/qr";

type ScannerControls = { stop: () => void };

export function ScanExperience() {
  const [token, setToken] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraMessage, setCameraMessage] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<ScannerControls | null>(null);

  const stopCamera = () => {
    controlsRef.current?.stop();
    controlsRef.current = null;
    setCameraActive(false);
  };

  const startCamera = async () => {
    setError("");
    setCameraMessage("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage("Camera access is not supported in this browser. Paste the QR token instead.");
      return;
    }
    try {
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      const reader = new BrowserQRCodeReader();
      setCameraActive(true);
      const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current!, (result) => {
        if (result) {
          const decoded = extractToken(result.getText());
          setToken(decoded);
          setCameraMessage("QR code detected. Verify the table below.");
          stopCamera();
        }
      });
      controlsRef.current = controls;
    } catch (e) {
      setCameraActive(false);
      setCameraMessage(messageOf(e) || "Camera could not be started. Check browser camera permission.");
    }
  };

  useEffect(() => () => controlsRef.current?.stop(), []);

  const resolve = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(""); setSuccess("");
    try {
      const result = await resolveTableQr(token, pin.trim() || undefined);
      setSuccess(`Connected to ${tableName(result.table)}. The session expires in about ${Math.max(1, Math.round(result.expires_in / 60))} minutes. Choose Dine in at checkout.`);
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  };

  return <main className="container" style={{ maxWidth: 560, paddingTop: 22 }}>
    <Link href="/" className="text-link"><ArrowLeft size={17} /> Home</Link>
    <div className="panel" style={{ marginTop: 20, textAlign: "center", padding: 28 }}>
      <div className="scan-disc" style={{ margin: "0 auto 16px", width: 82, height: 82 }}><QrCode size={44} /></div>
      <h1 style={{ fontFamily: "Georgia,serif", margin: 0 }}>Scan Table QR</h1>
      <p className="muted">Connect to your table before placing a dine-in order.</p>
      <div className="scanner-frame"><video ref={videoRef} muted playsInline aria-label="Live QR code camera preview" />{!cameraActive && <div className="scanner-placeholder"><Camera size={30}/><span>Camera preview</span></div>}</div>
      <div className="action-row" style={{ justifyContent: "center", margin: "12px 0 18px" }}>
        {!cameraActive ? <button className="outline-button" onClick={() => void startCamera()}><Camera size={15}/> Start camera scanner</button> : <button className="outline-button" onClick={stopCamera}><Square size={14}/> Stop scanner</button>}
      </div>
      {cameraMessage && <p className="muted" style={{ fontSize: 12 }}>{cameraMessage}</p>}
      <form onSubmit={resolve} className="portal-list" style={{ textAlign: "left" }}>
        <div className="field"><label>Table QR token or URL</label><input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Scan or paste the table QR content" required minLength={10}/></div>
        <div className="field"><label>Table PIN (only if required)</label><input value={pin} onChange={(e) => setPin(e.target.value)} placeholder="Optional PIN" autoComplete="off"/></div>
        {error && <div className="error-box">{error}</div>}
        {success && <div className="success-box">{success} <Link href="/menu" className="text-link">Go to menu</Link></div>}
        <button className="gold-button" disabled={busy || !token.trim()}>{busy ? "Verifying with cafe…" : "Connect table"}</button>
      </form>
    </div>
  </main>;
}
