import { PortalShell } from "@/features/portal/PortalShell";
import { RiderAssignments } from "@/features/rider/RiderAssignments";

export default function RiderAssignmentsPage() {
  return <PortalShell role="rider" section="assignments"><RiderAssignments /></PortalShell>;
}
