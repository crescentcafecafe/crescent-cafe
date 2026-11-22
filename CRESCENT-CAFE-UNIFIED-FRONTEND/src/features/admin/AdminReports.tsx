"use client";
import { useMemo, useState } from "react";
import { downloadFile } from "@/lib/api";
import { daysBetween, humanize, isoDate, money } from "@/lib/format";
import { averageOrderValue, granularityFor, presetRange, PRESETS, previousRange, trendPercent } from "@/lib/report-range";
import type { Preset, Range } from "@/lib/report-range";
import { useApi } from "@/lib/use-api";
import { useAction } from "@/lib/use-action";
import { BarChart, DataTable, EmptyState, Feedback, type Column } from "@/components/ui/ui";
import { RowSkeleton, useDelayedFlag } from "@/components/ui/Skeleton";
import { Sheet } from "@/components/ui/Sheet";
import type { ReportSeriesRow, SalesReport } from "@/lib/models";

const MAX_RANGE_DAYS = 400;
const EXPORTS = [["sales", "Sales by period", "Net and gross sales for each day or month"], ["items", "Items sold", "Quantity and revenue for each food item"], ["payments", "Payments by gateway", "Money received and refunded"], ["coupons", "Coupon usage", "Which offers were used and what they cost"]] as const;

function toRows<V extends object>(record: Record<string, V> | undefined) {
  return Object.entries(record ?? {}).map(([name, value]) => ({ name, ...value }));
}
const queryFor = (r: Range) => `start=${r.start}&end=${r.end}&granularity=${granularityFor(r)}`;

export function AdminReports() {
  const [preset, setPreset] = useState<Preset>("30d");
  const [applied, setApplied] = useState<Range>(() => presetRange("30d"));
  const [custom, setCustom] = useState<Range>(() => presetRange("30d"));
  const [downloadOpen, setDownloadOpen] = useState(false);
  const act = useAction();

  const rangeError = custom.end < custom.start ? "The end date must not be before the start date." : daysBetween(custom.start, custom.end) > MAX_RANGE_DAYS ? `Choose a range of at most ${MAX_RANGE_DAYS} days.` : "";
  const query = queryFor(applied);
  const report = useApi<SalesReport>(`/admin/reports/summary?${query}`);
  const before = useApi<SalesReport>(`/admin/reports/summary?${queryFor(previousRange(applied))}`);
  const showSkeleton = useDelayedFlag(report.loading && !report.data);
  const data = report.data; const totals = data?.totals;

  const choose = (id: Preset) => { setPreset(id); if (id !== "custom") setApplied(presetRange(id)); };
  const avg = totals ? averageOrderValue(totals.net_sales_paise, totals.orders_completed) : null;
  const trend = totals && before.data ? trendPercent(totals.net_sales_paise, before.data.totals.net_sales_paise) : null;

  const more: Array<[string, string | number]> = totals ? [
    ["Gross sales", money(totals.gross_sales_paise)], ["Orders placed", totals.orders_placed], ["Discounts", money(totals.discount_paise)], ["Tax collected", money(totals.tax_paise)],
    ["Delivery charges", money(totals.delivery_charge_paise)], ["Payments received", money(totals.payments_received_paise)], ["Cash collected", money(totals.cash_collected_paise)], ["Cancelled", totals.orders_cancelled], ["Rejected", totals.orders_rejected],
  ] : [];
  const seriesColumns: Array<Column<ReportSeriesRow>> = [
    { header: "Period", cell: (r) => r.period }, { header: "Placed", cell: (r) => r.orders_placed }, { header: "Completed", cell: (r) => r.orders_completed },
    { header: "Gross", cell: (r) => money(r.gross_sales_paise) }, { header: "Discounts", cell: (r) => money(r.discount_paise) }, { header: "Refunds", cell: (r) => money(r.refunds_paise) }, { header: "Net", cell: (r) => <b>{money(r.net_sales_paise)}</b> },
  ];
  const chart = useMemo(() => (data?.series ?? []).map((r) => ({ label: r.period, value: r.net_sales_paise })), [data]);
  const byType = toRows(data?.by_order_type); const byMethod = toRows(data?.by_payment_method); const gateways = toRows(data?.payments_by_gateway); const coupons = toRows(data?.coupon_usage);
  const fold = (title: string, body: React.ReactNode, isOpen = false) => <details className="panel fold report-fold" open={isOpen}><summary>{title}</summary>{body}</details>;

  return (
    <div className="portal-list">
      <div className="admin-toolbar">
        <div className="chip-bar flat" role="group" aria-label="Report period">{PRESETS.map((p) => <button key={p.id} type="button" className={`chip${preset === p.id ? " active" : ""}`} aria-pressed={preset === p.id} onClick={() => choose(p.id)}>{p.label}</button>)}</div>
        <button type="button" className="outline-button" disabled={!data} onClick={() => setDownloadOpen(true)}>Download</button>
      </div>
      {preset === "custom" && <form className="panel report-controls" onSubmit={(e) => { e.preventDefault(); if (!rangeError) setApplied(custom); }}>
        <div className="field"><label htmlFor="r-start">From</label><input id="r-start" type="date" value={custom.start} max={custom.end} onChange={(e) => setCustom({ ...custom, start: e.target.value })} /></div>
        <div className="field"><label htmlFor="r-end">To</label><input id="r-end" type="date" value={custom.end} min={custom.start} max={isoDate(0)} onChange={(e) => setCustom({ ...custom, end: e.target.value })} /></div>
        <button className="gold-button" type="submit">Show report</button>
        {rangeError && <div className="error-box full" role="alert">{rangeError}</div>}
      </form>}

      <Feedback loading={false} busy={act.busy} error={report.error || act.error} success={act.success} />
      {report.loading && !data ? (showSkeleton ? <RowSkeleton rows={3} /> : <div style={{ minHeight: 260 }} />) : data && totals && (<>
        <div className="kpi-grid">
          <div className="stat-card big"><small>Net sales</small><strong>{money(totals.net_sales_paise)}</strong>{trend !== null && <span className={`trend ${trend >= 0 ? "up" : "down"}`}>{trend >= 0 ? "Up" : "Down"} {Math.abs(trend)}% from the period before</span>}</div>
          <div className="stat-card"><small>Orders completed</small><strong>{totals.orders_completed}</strong></div>
          <div className="stat-card"><small>Average order</small><strong>{avg === null ? "—" : money(avg)}</strong></div>
          <div className="stat-card"><small>Refunds</small><strong>{money(totals.refunds_paise)}</strong></div>
        </div>
        <details className="panel fold report-fold"><summary>More numbers</summary><div className="stats-grid">{more.map(([label, value]) => <div className="stat-card" key={label}><small>{label}</small><strong>{value}</strong></div>)}</div></details>
        <section className="panel"><h2 style={{ marginTop: 0, fontSize: 18 }}>Net sales over time</h2>
          {data.series.length ? <><BarChart data={chart} label="Net sales per period" format={money} />{fold("See each period", <DataTable caption="Sales by period" columns={seriesColumns} rows={data.series} rowKey={(r) => r.period} />)}</> : <EmptyState title="No sales in this period">Try a longer period.</EmptyState>}
        </section>
        {fold("Best-selling items", data.best_selling_items.length ? <DataTable caption="Best-selling items" columns={[{ header: "Item", cell: (r) => r.item }, { header: "Sold", cell: (r) => r.quantity }, { header: "Revenue", cell: (r) => money(r.revenue_paise) }]} rows={data.best_selling_items} rowKey={(r) => r.item} /> : <p className="field-hint">No items sold in this period.</p>, true)}
        {fold("By order type", byType.length ? <DataTable caption="Sales by order type" columns={[{ header: "Type", cell: (r) => <span className="capitalize">{humanize(r.name)}</span> }, { header: "Orders", cell: (r) => r.orders }, { header: "Sales", cell: (r) => money(r.sales_paise) }]} rows={byType} rowKey={(r) => r.name} /> : <p className="field-hint">No completed orders.</p>)}
        {fold("By payment method", byMethod.length ? <DataTable caption="Sales by payment method" columns={[{ header: "Method", cell: (r) => <span className="capitalize">{humanize(r.name)}</span> }, { header: "Orders", cell: (r) => r.orders }, { header: "Sales", cell: (r) => money(r.sales_paise) }]} rows={byMethod} rowKey={(r) => r.name} /> : <p className="field-hint">No completed orders.</p>)}
        {fold("Online payments by provider", gateways.length ? <DataTable caption="Payments by gateway" columns={[{ header: "Provider", cell: (r) => <span className="capitalize">{humanize(r.name)}</span> }, { header: "Payments", cell: (r) => r.payments }, { header: "Received", cell: (r) => money(r.received_paise) }, { header: "Refunded", cell: (r) => money(r.refunded_paise) }]} rows={gateways} rowKey={(r) => r.name} /> : <p className="field-hint">No payments.</p>)}
        {fold("Offers used", coupons.length ? <DataTable caption="Coupon usage" columns={[{ header: "Offer", cell: (r) => r.name }, { header: "Times used", cell: (r) => r.redemptions }, { header: "Discount given", cell: (r) => money(r.discount_paise) }]} rows={coupons} rowKey={(r) => r.name} /> : <p className="field-hint">No offers used.</p>)}
        <p className="field-hint">Sales are counted when an order is completed. Net sales are gross sales minus refunds. Times are shown in {data.range.timezone}.</p>
      </>)}

      <Sheet open={downloadOpen} title="Download a report" onClose={() => setDownloadOpen(false)}>
        <p className="field-hint">Downloads a spreadsheet (CSV) for {applied.start === applied.end ? applied.start : `${applied.start} to ${applied.end}`}.</p>
        {EXPORTS.map(([kind, label, help]) => <button key={kind} type="button" className="choice-card" disabled={act.busy} onClick={() => void act.run(() => downloadFile(`/admin/reports/export?kind=${kind}&${query}`, `crescent-${kind}-${applied.start}-${applied.end}.csv`), "Report downloaded.").then(() => setDownloadOpen(false))}><span><b>{label}</b><small>{help}</small></span></button>)}
      </Sheet>
    </div>
  );
}
