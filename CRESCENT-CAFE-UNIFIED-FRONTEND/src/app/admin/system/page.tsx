import { PortalShell } from "@/features/portal/PortalShell";
import { AdminSystem } from "@/features/admin/AdminSystem";

export default function AdminSystemPage() {
  return <PortalShell role="admin" section="system"><AdminSystem /></PortalShell>;
}
