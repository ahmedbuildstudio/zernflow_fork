import { getWorkspace } from "@/lib/workspace";
import { BroadcastsView } from "./broadcasts-view";
import { ChannelReconnectBanner } from "@/components/channel-reconnect-banner";

export default async function BroadcastsPage() {
  const { workspace, supabase } = await getWorkspace();

  const { data: broadcasts } = await supabase
    .from("broadcasts")
    .select("*")
    .eq("workspace_id", workspace.id)
    .order("created_at", { ascending: false });

  return (
    <><ChannelReconnectBanner /><BroadcastsView
      broadcasts={broadcasts ?? []}
      workspaceId={workspace.id}
    /></>
  );
}
