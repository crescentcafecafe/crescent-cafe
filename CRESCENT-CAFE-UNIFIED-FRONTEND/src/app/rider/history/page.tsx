import { PortalShell } from "@/features/portal/PortalShell";
import { RiderHistory } from "@/features/rider/RiderHistory";

export default function RiderHistoryPage() {
  return <PortalShell role="rider" section="history"><RiderHistory /></PortalShell>;
}
