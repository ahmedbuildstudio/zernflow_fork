import { getWorkspace } from "@/lib/workspace";
import { supportsDmAutomation } from "@/lib/platforms";
import { InboxView } from "./inbox-view";
import { ChannelReconnectBanner } from "@/components/channel-reconnect-banner";

export default async function InboxPage() {
  const { workspace, supabase } = await getWorkspace();

  const { data: conversations } = await supabase
    .from("conversations")
    .select("*, contacts(*), messages(created_at, direction)")
    .eq("workspace_id", workspace.id)
    .order("last_message_at", { ascending: false, nullsFirst: false })
    .limit(50);

  const dmConversations = (conversations ?? []).filter((c) =>
    supportsDmAutomation(c.platform)
  ).map((c: any) => ({
    ...c,
    lastIncomingAt: c.messages?.filter((m: any) => m.direction === "inbound").sort((a: any, b: any) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]?.created_at ?? null,
  }));

  return (
    <><ChannelReconnectBanner /><InboxView
      conversations={dmConversations}
      workspaceId={workspace.id}
    /></>
  );
}
