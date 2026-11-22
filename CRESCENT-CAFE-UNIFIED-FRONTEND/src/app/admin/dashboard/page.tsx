import { PortalShell } from "@/features/portal/PortalShell";
import { AdminDashboard } from "@/features/admin/AdminDashboard";

export default function AdminDashboardPage() {
  return <PortalShell role="admin" section="dashboard"><AdminDashboard /></PortalShell>;
}
