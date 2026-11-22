import { PortalShell } from "@/features/portal/PortalShell";
import { AdminSettings } from "@/features/admin/AdminSettings";

export default function AdminSettingsPage() {
  return <PortalShell role="admin" section="settings"><AdminSettings /></PortalShell>;
}
