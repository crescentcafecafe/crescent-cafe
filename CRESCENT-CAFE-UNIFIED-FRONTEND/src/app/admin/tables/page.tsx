import { PortalShell } from "@/features/portal/PortalShell";
import { AdminTables } from "@/features/admin/AdminTables";

export default function AdminTablesPage() {
  return <PortalShell role="admin" section="tables"><AdminTables /></PortalShell>;
}
