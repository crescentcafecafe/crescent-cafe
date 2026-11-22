import { PortalShell } from "@/features/portal/PortalShell";
import { AdminReports } from "@/features/admin/AdminReports";

export default function AdminReportsPage() {
  return <PortalShell role="admin" section="reports"><AdminReports /></PortalShell>;
}
