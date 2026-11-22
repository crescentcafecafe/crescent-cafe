import { PortalShell } from "@/features/portal/PortalShell";
import { AdminOffers } from "@/features/admin/AdminOffers";

export default function AdminOffersPage() {
  return <PortalShell role="admin" section="offers"><AdminOffers /></PortalShell>;
}
