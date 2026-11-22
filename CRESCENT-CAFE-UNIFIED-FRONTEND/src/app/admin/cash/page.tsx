import { PortalShell } from "@/features/portal/PortalShell";
import { AdminCash } from "@/features/admin/AdminCash";

export default function AdminCashPage() {
  return <PortalShell role="admin" section="cash"><AdminCash /></PortalShell>;
}
