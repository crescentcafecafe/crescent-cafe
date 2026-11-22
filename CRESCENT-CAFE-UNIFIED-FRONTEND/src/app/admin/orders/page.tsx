import { PortalShell } from "@/features/portal/PortalShell";
import { AdminOrders } from "@/features/admin/AdminOrders";

export default function AdminOrdersPage() {
  return <PortalShell role="admin" section="orders"><AdminOrders /></PortalShell>;
}
