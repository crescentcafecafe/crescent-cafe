import { PortalShell } from "@/features/portal/PortalShell";
import { RiderDashboard } from "@/features/rider/RiderDashboard";

export default function RiderDashboardPage() {
  return <PortalShell role="rider" section="dashboard"><RiderDashboard /></PortalShell>;
}
