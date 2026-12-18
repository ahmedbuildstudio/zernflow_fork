import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeChannelLabels } from "@/lib/channel-view";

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

export async function GET() {
  try {
    const supabase = await createClient();
    const workspace = await getWorkspace(supabase);
    if (!workspace)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data, error } = await (supabase as any)
      .from("channels")
      .select("*, workspace_zernio_keys(label)")
      .eq("workspace_id", workspace.id)
      .order("created_at", { ascending: false });

    if (error)
      return NextResponse.json({ error: error.message || "Failed to load channels" }, { status: 500 });

    return NextResponse.json(normalizeChannelLabels(data), { status: 200 });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to load channels" }, { status: 500 });
  }
}
