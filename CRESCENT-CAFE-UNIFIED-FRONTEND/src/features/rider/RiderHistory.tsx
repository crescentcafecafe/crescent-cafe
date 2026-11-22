"use client";
import { formatDate } from "@/lib/format";
import { usePage } from "@/features/portal/usePage";
import { DataTable, EmptyState, Feedback, Panel, StatusPill, type Column } from "@/components/ui/ui";
import type { Assignment } from "@/lib/models";

export function RiderHistory() {
  const page = usePage<Assignment[]>("/deliveries/mine?active=false");
  const rows = page.data ?? [];
  const columns: Array<Column<Assignment>> = [
    { header: "Order", cell: (a) => a.order?.order_number || (a.order?.id ?? "").slice(0, 12) },
    { header: "Customer", cell: (a) => a.order?.customer_name || "Customer" },
    { header: "Status", cell: (a) => <StatusPill value={a.status} /> },
    { header: "Completed", cell: (a) => formatDate(a.completed_at || a.order?.updated_at) },
  ];
  return (
    <Panel title="Delivery history" count={rows.length}>
      <Feedback {...page.status} />
      {rows.length ? <DataTable caption="Delivery history" columns={columns} rows={rows} rowKey={(a) => a.assignment_id} /> : <EmptyState title="No past deliveries yet">Completed and rejected deliveries appear here.</EmptyState>}
    </Panel>
  );
}
