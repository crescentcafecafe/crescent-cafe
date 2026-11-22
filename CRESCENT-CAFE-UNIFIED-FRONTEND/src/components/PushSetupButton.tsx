"use client";
import { useState } from "react";
import { BellRing } from "lucide-react";
import { enableBrowserPush, type PushSetupResult } from "@/lib/push";

export function PushSetupButton() {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<PushSetupResult | null>(null);
  const activate = async () => {
    setBusy(true);
    const response = await enableBrowserPush();
    setResult(response);
    setBusy(false);
  };
  const message = !result ? "Turn on notifications" : result.status === "enabled" ? "Notifications are on for this device." : result.status === "not-configured" ? "Notifications are not available right now." : result.status === "unsupported" ? "This browser does not support notifications." : result.status === "denied" ? "Notifications are blocked. Allow them in your browser settings for this site." : result.message;
  return <div className="push-control"><button className="outline-button" type="button" onClick={() => void activate()} disabled={busy}><BellRing size={15} /> {busy ? "Enabling…" : result?.status === "enabled" ? "Refresh notification setup" : "Turn on notifications"}</button><small className="muted">{message}</small></div>;
}
