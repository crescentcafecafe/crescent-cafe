import { PortalShell } from "@/features/portal/PortalShell";
import { AdminPayments } from "@/features/admin/AdminPayments";

export default function AdminPaymentsPage() {
  return <PortalShell role="admin" section="payments"><AdminPayments /></PortalShell>;
}
