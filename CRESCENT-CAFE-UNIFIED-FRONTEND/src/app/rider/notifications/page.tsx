import { PortalShell } from "@/features/portal/PortalShell";
import { NotificationCenter } from "@/components/NotificationCenter";

export default function RiderNotificationsPage() {
  return <PortalShell role="rider" section="notifications"><NotificationCenter role="rider" /></PortalShell>;
}
