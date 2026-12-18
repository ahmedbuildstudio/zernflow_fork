import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { syncWorkspaceChannels } from "@/lib/zernio-sync";
import { getPublicAppUrl } from "@/lib/public-url";

export const dynamic = "force-dynamic";

async function getWorkspace(supabase: Awaited<ReturnType<typeof createClient>>) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: membership } = await supabase
    .from("workspace_members")
    .select("workspace_id, workspaces(*)")
    .eq("user_id", user.id)
    .limit(1)
    .single();

  if (!membership?.workspaces) return null;
  return membership.workspaces;
}

export async function POST() {
  try {
    const supabase = await createClient();
    const workspace = await getWorkspace(supabase);
    if (!workspace)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const result = await syncWorkspaceChannels(workspace.id, {
      appUrl: getPublicAppUrl(),
    });

    // A successful provider sync is authoritative: clear stale local health flags.
    const service = await createServiceClient();
    await service.from("channels").update({ needs_reconnect: false, reconnect_reason: null }).eq("workspace_id", workspace.id);

    if (!result.hasKeys) {
      // No keys remain: mark existing channels inactive so the UI doesn't show
      // stale "connected" accounts that can no longer be synced/used.
      const { data: deactivatedRows } = await (service as any)
        .from("channels")
        .update({ is_active: false, zernio_key_id: null })
        .eq("workspace_id", workspace.id)
        .eq("is_active", true)
        .select("id");
      const deactivated = (deactivatedRows || []).length;

      return NextResponse.json({
        ...result,
        channels: [],
        synced: {
          ...result.synced,
          deactivated,
        },
        message: "No Zernio API keys configured. Existing channels were deactivated.",
      });
    }

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Failed to sync channels:", message);
    return NextResponse.json(
      { error: `Failed to sync channels: ${message}` },
      { status: 500 }
    );
  }
}
