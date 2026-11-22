"use client";
import { downloadFile } from "@/lib/api";
import { formatDate, money } from "@/lib/format";
import { usePage } from "@/features/portal/usePage";
import { DataTable, EmptyState, Feedback, Panel, type Column } from "@/components/ui/ui";
import type { InvoiceRow, Paginated } from "@/lib/models";

export function AdminInvoices() {
  const page = usePage<Paginated<InvoiceRow>>("/admin/invoices?limit=70");
  const rows = page.data?.items ?? [];
  const columns: Array<Column<InvoiceRow>> = [
    { header: "Invoice", cell: (i) => <b>{i.invoice_number}</b> },
    { header: "Order", cell: (i) => i.order_id.slice(0, 12) },
    { header: "Issued", cell: (i) => formatDate(i.issued_at) },
    { header: "Total", cell: (i) => money(i.total_paise) },
    { header: "Download", cell: (i) => <button className="small-button" disabled={page.act.busy} onClick={() => void page.act.run(() => downloadFile(`/invoices/order/${i.order_id}/pdf`, `crescent-invoice-${i.invoice_number}.pdf`))}>Download PDF</button> },
  ];
  return (
    <Panel title="Issued invoices" count={page.data?.total ?? rows.length}>
      <Feedback {...page.status} />
      {rows.length ? <DataTable caption="Issued invoices" columns={columns} rows={rows} rowKey={(i) => i.id} /> : <EmptyState title="No invoices issued yet" />}
    </Panel>
  );
}
