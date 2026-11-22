"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { useDialogs } from "@/lib/dialogs";
import { useAction } from "@/lib/use-action";
import { Feedback, Notice, Panel } from "@/components/ui/ui";
import { NotificationCenter } from "@/components/NotificationCenter";

export function AdminNotifications() {
  const [title, setTitle] = useState(""); const [body, setBody] = useState("");
  const dialogs = useDialogs();
  const act = useAction(() => { setTitle(""); setBody(""); });
  const send = async () => {
    const ok = await dialogs.confirm({ title: "Send to all opted-in customers?", message: `"${title.trim()}" will be sent as a push notification. This cannot be undone.`, confirmLabel: "Send now" });
    if (ok) await act.run(() => api("/admin/notifications/broadcast", { method: "POST", body: JSON.stringify({ title: title.trim(), body: body.trim() }) }), "Notification sent.");
  };
  return (<div className="portal-list">
    <Panel title="Your notifications"><NotificationCenter role="admin" /></Panel>
    <Panel title="Promotional notification">
      <div className="narrow">
        <Feedback busy={act.busy} error={act.error} success={act.success} />
        <Notice>Broadcasts go only to customers who opted in to marketing. The backend cannot target individual customers or riders.</Notice>
        <div className="portal-list">
          <div className="field"><label htmlFor="n-title">Title</label><input id="n-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} /><small className="muted">{title.length}/100</small></div>
          <div className="field"><label htmlFor="n-body">Message</label><textarea id="n-body" value={body} onChange={(e) => setBody(e.target.value)} maxLength={300} /><small className="muted">{body.length}/300</small></div>
          <button className="gold-button" disabled={act.busy || !title.trim() || !body.trim()} onClick={() => void send()}>Send to opted-in customers</button>
        </div>
      </div>
    </Panel></div>
  );
}
