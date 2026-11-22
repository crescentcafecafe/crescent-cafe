"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { cleanPhone, formatDate, humanize, money } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { useDialogs } from "@/lib/dialogs";
import { usePage } from "@/features/portal/usePage";
import { DataTable, EmptyState, Feedback, Panel, StatusPill, type Column } from "@/components/ui/ui";
import type { AdminRider, DeliveryRow } from "@/lib/models";

export function AdminRiders() {
  const page = usePage<AdminRider[]>("/admin/riders");
  const dialogs = useDialogs();
  const { act } = page;
  const rows = page.data ?? [];

  const create = async () => {
    const v = await dialogs.form({ title: "Add delivery rider", submitLabel: "Create rider", description: "The rider signs in with their mobile number and must change this temporary password on first login.", fields: [
      { name: "name", label: "Full name", required: true, maxLength: 100 },
      { name: "phone", label: "Mobile number", type: "tel", required: true },
      { name: "email", label: "Email (optional)", type: "email" },
      { name: "vehicle", label: "Vehicle details (optional)", placeholder: "Bike, KA 01 AB 1234", maxLength: 100 },
      { name: "password", label: "Temporary password", type: "password", required: true, help: "At least 10 characters with upper and lower case letters and a number." }] });
    if (v) await act.run(() => api("/admin/riders", { method: "POST", body: JSON.stringify({ name: v.name, phone: cleanPhone(v.phone), email: v.email || null, vehicle_info: v.vehicle || null, password: v.password }) }), "Rider account created.");
  };
  const toggleActive = async (r: AdminRider) => {
    const ok = await dialogs.confirm({ title: `${r.is_active ? "Deactivate" : "Activate"} ${r.name}?`, message: r.is_active ? "They can no longer sign in or receive deliveries." : "They can sign in and receive deliveries again.", confirmLabel: r.is_active ? "Deactivate" : "Activate", danger: r.is_active });
    if (ok) await act.run(() => api(`/admin/riders/${r.id}`, { method: "PATCH", body: JSON.stringify({ is_active: !r.is_active }) }), "Rider updated.");
  };

  const resetPassword = async (r: AdminRider) => {
    const v = await dialogs.form({ title: `Reset password for ${r.name}`, submitLabel: "Reset password", danger: true, description: "They are signed out everywhere and must choose a new password at next sign-in. Tell them the temporary password in person.", fields: [{ name: "password", label: "Temporary password", type: "password", required: true, help: "At least 10 characters with upper and lower case letters and a number." }] });
    if (v) await act.run(() => api(`/admin/riders/${r.id}/reset-password`, { method: "POST", body: JSON.stringify({ new_password: v.password }) }), "Password reset. The rider must change it at next sign-in.");
  };

  const columns: Array<Column<AdminRider>> = [
    { header: "Rider", cell: (r) => <b>{r.name}</b> },
    { header: "Phone", cell: (r) => r.phone },
    { header: "Vehicle", cell: (r) => r.vehicle_info || "—" },
    { header: "Account", cell: (r) => <StatusPill value={r.is_active ? "active" : "inactive"} /> },
    { header: "Duty", cell: (r) => <StatusPill value={r.is_available ? "available" : "off duty"} /> },
    { header: "Active job", cell: (r) => (r.has_active_delivery ? "Assigned" : "—") },
    { header: "Action", cell: (r) => <div className="action-row"><button className="small-button" disabled={act.busy} onClick={() => void toggleActive(r)}>{r.is_active ? "Deactivate" : "Activate"}</button><button className="small-button" disabled={act.busy} onClick={() => void resetPassword(r)}>Reset password</button></div> },
  ];
  return (
    <div className="portal-list">
    <Panel title="Delivery riders" count={rows.length} actions={<button className="small-button primary" onClick={() => void create()}>+ Add rider</button>}>
      <Feedback {...page.status} />
      {rows.length ? <DataTable caption="Delivery riders" columns={columns} rows={rows} rowKey={(r) => r.id} /> : <EmptyState title="No riders yet">Add a rider to start assigning deliveries.</EmptyState>}
    </Panel>
    <DeliveriesPanel />
    </div>
  );
}

function DeliveriesPanel() {
  const [state, setState] = useState<"active" | "history">("active");
  const list = useApi<DeliveryRow[]>(`/admin/deliveries?state=${state}&limit=50`, { live: true });
  const rows = list.data ?? [];
  const dialogs = useDialogs();
  const act = useAction(() => list.reload());
  const cancel = async (d: DeliveryRow) => {
    const v = await dialogs.form({ title: `Take ${d.order.order_number} off ${d.rider.name}?`, submitLabel: "Cancel assignment", danger: true, description: "The order goes back to ready so you can assign another rider.", fields: [{ name: "reason", label: "Reason", required: true, maxLength: 300 }] });
    if (v) await act.run(() => api(`/admin/assignments/${d.assignment_id}/cancel`, { method: "POST", body: JSON.stringify({ reason: v.reason }) }), "Assignment cancelled.");
  };
  return (
    <Panel title="Deliveries" count={rows.length} actions={<div className="chip-group" role="group" aria-label="Delivery list">{(["active", "history"] as const).map((x) => <button key={x} className={`chip ${state === x ? "active" : ""}`} aria-pressed={state === x} onClick={() => setState(x)}>{x === "active" ? "Active" : "Finished"}</button>)}</div>}>
      <Feedback loading={list.loading} busy={act.busy} error={list.error || act.error} success={act.success} />
      {rows.length ? <DataTable caption="Deliveries" rows={rows} rowKey={(d) => d.assignment_id} columns={[
        { header: "Order", cell: (d) => <><b>{d.order.order_number}</b><br /><small className="muted">{d.order.total_paise != null ? money(d.order.total_paise) : ""}</small></> },
        { header: "Rider", cell: (d) => <>{d.rider.name}<br /><small className="muted">{d.rider.phone}</small></> },
        { header: "Status", cell: (d) => <><StatusPill value={d.status} />{d.reject_reason ? <small className="muted block">{d.reject_reason}</small> : null}</> },
        { header: "Offered", cell: (d) => formatDate(d.offered_at) },
        { header: "Picked up", cell: (d) => formatDate(d.picked_up_at) },
        { header: "Delivered", cell: (d) => (d.completed_at ? formatDate(d.completed_at) : humanize(d.status)) },
        { header: "Action", cell: (d) => (state === "active" && ["offered", "accepted"].includes(d.status) ? <button className="small-button danger" disabled={act.busy} onClick={() => void cancel(d)}>Cancel assignment</button> : null) },
      ]} /> : !list.loading && <EmptyState title={state === "active" ? "No active deliveries" : "No finished deliveries yet"} />}
    </Panel>
  );
}
