import { PortalShell } from "@/features/portal/PortalShell";
import { AdminNotifications } from "@/features/admin/AdminNotifications";

export default function AdminNotificationsPage() {
  return <PortalShell role="admin" section="notifications"><AdminNotifications /></PortalShell>;
}
