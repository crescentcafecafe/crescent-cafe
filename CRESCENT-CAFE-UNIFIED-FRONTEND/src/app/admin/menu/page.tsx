import { PortalShell } from "@/features/portal/PortalShell";
import { AdminMenu } from "@/features/admin/AdminMenu";

export default function AdminMenuPage() {
  return <PortalShell role="admin" section="menu"><AdminMenu /></PortalShell>;
}
