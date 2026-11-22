import { PortalShell } from "@/features/portal/PortalShell";
import { AdminCustomers } from "@/features/admin/AdminCustomers";

export default function AdminCustomersPage() {
  return <PortalShell role="admin" section="customers"><AdminCustomers /></PortalShell>;
}
