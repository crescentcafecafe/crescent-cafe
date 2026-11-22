import { PortalShell } from "@/features/portal/PortalShell";
import { AdminRiders } from "@/features/admin/AdminRiders";

export default function AdminRidersPage() {
  return <PortalShell role="admin" section="riders"><AdminRiders /></PortalShell>;
}
