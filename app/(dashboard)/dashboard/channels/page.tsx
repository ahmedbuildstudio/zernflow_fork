import { getWorkspace } from "@/lib/workspace";
import { normalizeChannelLabels } from "@/lib/channel-view";
import { listWorkspaceZernioKeys } from "@/lib/zernio-keys";
import { ChannelsView } from "./channels-view";

export const dynamic = "force-dynamic";

export default async function ChannelsPage() {
  const { workspace, supabase } = await getWorkspace();

  const { data: channels } = await (supabase as any)
    .from("channels")
    .select("*, workspace_zernio_keys(label)")
    .eq("workspace_id", workspace.id)
    .order("created_at", { ascending: false });

  // Channels are derived from Zernio accounts. With no saved keys there is
  // nothing to sync or use, so don't render stale rows as live connections.
  const keys = await listWorkspaceZernioKeys(workspace.id);
  const visibleChannels = keys.length > 0 ? channels : [];

  return (
    <ChannelsView
      channels={normalizeChannelLabels(visibleChannels)}
      workspaceId={workspace.id}
    />
  );
}
