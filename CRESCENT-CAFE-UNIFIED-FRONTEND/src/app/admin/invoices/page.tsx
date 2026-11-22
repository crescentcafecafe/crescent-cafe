import { PortalShell } from "@/features/portal/PortalShell";
import { AdminInvoices } from "@/features/admin/AdminInvoices";

export default function AdminInvoicesPage() {
  return <PortalShell role="admin" section="invoices"><AdminInvoices /></PortalShell>;
}
