"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import QRCode from "qrcode";

/** Renders a QR code for `value` as a crisp image (generated in the browser; nothing is sent anywhere). */
export function QrImage({ value, size = 220, alt }: { value: string; size?: number; alt: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: "M" }).then((url) => { if (active) setSrc(url); }, () => { if (active) setSrc(""); });
    return () => { active = false; };
  }, [value, size]);
  // eslint-disable-next-line @next/next/no-img-element -- a generated data: URL; the image optimizer does not apply
  return src ? <img className="qr-image" src={src} width={size} height={size} alt={alt} /> : <div className="qr-image" style={{ width: size, height: size }} aria-busy="true" />;
}

export async function qrPngDataUrl(value: string, size = 720) {
  return QRCode.toDataURL(value, { width: size, margin: 2, errorCorrectionLevel: "M" });
}

export type StickerItem = { key: string; title: string; subtitle?: string; url: string };

/** Printable sheet of table stickers. Mount it and the browser print dialog opens; only the stickers are printed. */
export function QrPrintSheet({ items, onDone }: { items: StickerItem[]; onDone: () => void }) {
  useEffect(() => {
    document.body.classList.add("print-qr");
    const finish = () => { document.body.classList.remove("print-qr"); onDone(); };
    window.addEventListener("afterprint", finish, { once: true });
    const timer = setTimeout(() => window.print(), 600); // let the QR images finish rendering first
    return () => { clearTimeout(timer); window.removeEventListener("afterprint", finish); document.body.classList.remove("print-qr"); };
  }, [onDone]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="qr-print-root" aria-hidden="true">
      {items.map((it) => (
        <div className="qr-sticker" key={it.key}>
          <QrImage value={it.url} size={260} alt={`QR code for ${it.title}`} />
          <h3>{it.title}</h3>
          {it.subtitle && <p>{it.subtitle}</p>}
          <p>Scan to order from your table</p>
        </div>
      ))}
    </div>,
    document.body,
  );
}
