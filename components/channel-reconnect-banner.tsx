import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { getWorkspace } from "@/lib/workspace";

export async function ChannelReconnectBanner() {
  const { workspace, supabase } = await getWorkspace();
  const { data } = await supabase.from("channels").select("id, display_name, username, reconnect_reason").eq("workspace_id", workspace.id).eq("needs_reconnect", true);
  if (!data?.length) return null;
  return <div className="mx-6 mt-4 flex items-center gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/30 dark:text-red-200"><AlertTriangle className="h-4 w-4 shrink-0" /><span className="flex-1">{data.length} channel connection{data.length === 1 ? " needs" : "s need"} reconnecting. Sending and automated replies are paused until it is fixed.</span><Link href="/dashboard/channels" className="font-medium underline">Reconnect in Channels</Link></div>;
}
