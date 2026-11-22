import { PortalShell } from "@/features/portal/PortalShell";
import { ChatWorkspace } from "@/features/portal/ChatWorkspace";

export default function AdminChatPage() {
  return <PortalShell role="admin" section="chat"><ChatWorkspace role="admin" /></PortalShell>;
}
