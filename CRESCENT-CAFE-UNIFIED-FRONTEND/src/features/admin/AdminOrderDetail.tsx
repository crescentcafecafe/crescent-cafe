"use client";
import { api } from "@/lib/api";
import { formatDate, humanize, money } from "@/lib/format";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { useDialogs } from "@/lib/dialogs";
import { Modal } from "@/components/ui/Modal";
import { DataTable, Feedback, KeyValueRows, StatusPill } from "@/components/ui/ui";
import { accuracyInfo, mapLink, pinOf } from "@/lib/geo";
import type { OrderDetail } from "@/lib/models";

const FINISHED = ["completed", "cancelled", "rejected", "refund_pending", "refunded"];

/** Everything about one order: items, totals, payments, rider, and the full status history. */
export function AdminOrderDetail({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const detail = useApi<OrderDetail>(`/admin/orders/${id}`, { live: true });
  const act = useAction(() => { detail.reload(); onChanged(); });
  const dialogs = useDialogs();
  const o = detail.data;

  const cancel = async () => {
    if (!o) return;
    const v = await dialogs.form({ title: `Cancel order ${o.order_number}`, description: "The customer is told the reason. Paid online orders move to refund.", submitLabel: "Cancel order", danger: true, fields: [{ name: "reason", label: "Reason", type: "textarea", required: true, maxLength: 300 }] });
    if (v) await act.run(() => api(`/admin/orders/${o.id}/cancel`, { method: "POST", body: JSON.stringify({ reason: v.reason }) }), "Order cancelled.");
  };
  const resendOtp = async () => {
    if (!o) return;
    const ok = await dialogs.confirm({ title: "Send a new delivery OTP?", message: "The customer gets a fresh code on their phone. You will not see the code, and the old one stops working.", confirmLabel: "Send new OTP" });
    if (ok) await act.run(() => api(`/admin/orders/${o.id}/delivery-otp/resend`, { method: "POST" }), "A new OTP was sent to the customer.");
  };
  const complete = async () => { if (o) await act.run(() => api(`/admin/orders/${o.id}/status`, { method: "POST", body: JSON.stringify({ status: "completed" }) }), "Order completed."); };

  return (
    <Modal title={o ? `Order ${o.order_number}` : "Order"} onClose={onClose}>
      <Feedback loading={detail.loading && !o} busy={act.busy} error={detail.error || act.error} success={act.success} />
      {o && <>
        <KeyValueRows rows={[
          ["Status", humanize(o.status)], ["Type", humanize(o.order_type) + (o.table_label ? ` · ${o.table_label}` : "")], ["Placed", formatDate(o.created_at)],
          ["Customer", `${o.customer_name || "Walk-in"}${o.customer_phone ? ` · ${o.customer_phone}` : ""}`],
          ["Payment", `${humanize(o.payment_method ?? "")} · ${humanize(o.payment_status)}`],
          ...(o.coupon_code ? [["Coupon", o.coupon_code] as [string, string]] : []),
          ...(o.special_instructions ? [["Notes", o.special_instructions] as [string, string]] : []),
          ...(o.delivery_address ? [["Deliver to", <>{[o.delivery_address.line1, o.delivery_address.line2, o.delivery_address.landmark, o.delivery_address.city, o.delivery_address.postal_code].filter(Boolean).join(", ")}{(() => { const pin = pinOf(o.delivery_address); return pin ? <> · <a className="text-link" href={mapLink(pin)} target="_blank" rel="noreferrer">Exact pin ({accuracyInfo(o.delivery_address?.location_source === "gps" ? pin.accuracy_m : null).label})</a></> : <> · <span className="muted">no map pin</span></>; })()}</>] as [string, React.ReactNode]] : []),
          ...(o.delivery?.rider ? [["Rider", `${o.delivery.rider.name} · ${o.delivery.rider.phone} (${humanize(o.delivery.status)})`] as [string, string]] : []),
          ...(o.rejection_reason ? [["Rejected because", o.rejection_reason] as [string, string]] : []),
          ...(o.cancellation_reason ? [["Cancelled because", o.cancellation_reason] as [string, string]] : []),
        ]} />
        <div className="action-row" style={{ margin: "12px 0" }}>
          {o.status === "ready" && o.order_type !== "delivery" && <button className="small-button primary" disabled={act.busy} onClick={() => void complete()}>Mark served / collected</button>}
          {o.status === "out_for_delivery" && <button className="small-button" disabled={act.busy} onClick={() => void resendOtp()}>Resend delivery OTP</button>}
          {!FINISHED.includes(o.status) && <button className="small-button danger" disabled={act.busy} onClick={() => void cancel()}>Cancel order</button>}
        </div>
        <h3 style={{ margin: "8px 0" }}>Items</h3>
        <DataTable caption="Order items" rows={o.items} rowKey={(i) => i.id} columns={[
          { header: "Item", cell: (i) => <><b>{i.name}</b>{i.variant_name ? ` · ${i.variant_name}` : ""}{i.customizations?.length ? <><br /><small className="muted">{i.customizations.map((c) => c.name).join(", ")}</small></> : null}{i.notes ? <><br /><small className="muted">“{i.notes}”</small></> : null}</> },
          { header: "Qty", cell: (i) => i.quantity }, { header: "Price", cell: (i) => money(i.unit_price_paise) }, { header: "Total", cell: (i) => money(i.line_total_paise) },
        ]} />
        <KeyValueRows rows={[
          ["Subtotal", money(o.subtotal_paise ?? 0)],
          ...((o.discount_paise ?? 0) > 0 ? [["Discount", `− ${money(o.discount_paise ?? 0)}`] as [string, string]] : []),
          ["Tax", money(o.tax_paise ?? 0)],
          ...((o.delivery_charge_paise ?? 0) > 0 ? [["Delivery", money(o.delivery_charge_paise ?? 0)] as [string, string]] : []),
          ["Total", money(o.total_paise)],
        ]} />
        {!!o.payments?.length && <>
          <h3 style={{ margin: "12px 0 8px" }}>Payments</h3>
          <DataTable caption="Payments" rows={o.payments} rowKey={(p) => p.id} columns={[
            { header: "Method", cell: (p) => humanize(p.gateway || p.method || "") }, { header: "Status", cell: (p) => <StatusPill value={p.status} /> },
            { header: "Amount", cell: (p) => money(p.amount_paise) }, { header: "Refunded", cell: (p) => (p.refunded_paise ? money(p.refunded_paise) : "—") }, { header: "Paid", cell: (p) => formatDate(p.paid_at) },
          ]} />
        </>}
        {!!o.history?.length && <>
          <h3 style={{ margin: "12px 0 8px" }}>History</h3>
          <ol className="timeline">{o.history.map((h, i) => <li key={i}><b>{humanize(h.to)}</b> <small className="muted">{formatDate(h.at)}{h.actor_role ? ` · ${h.actor_role}` : ""}</small>{h.reason ? <div className="muted">{h.reason}</div> : null}</li>)}</ol>
        </>}
      </>}
    </Modal>
  );
}
