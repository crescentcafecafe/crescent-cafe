import { PortalShell } from "@/features/portal/PortalShell";
import { ChatWorkspace } from "@/features/portal/ChatWorkspace";

export default function RiderChatPage() {
  return <PortalShell role="rider" section="chat"><ChatWorkspace role="rider" /></PortalShell>;
}
