import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { CONNECTABLE_PLATFORMS, isSupportedPlatform } from "@/lib/platforms";
import { getAllZernioClients } from "@/lib/zernio-keys";
import { getPublicAppUrl } from "@/lib/public-url";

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

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const workspace = await getWorkspace(supabase);
  if (!workspace)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { platform, keyId } = await request.json();

  if (!isSupportedPlatform(platform)) {
    return NextResponse.json({ error: `Unsupported platform. Must be one of: ${CONNECTABLE_PLATFORMS.join(", ")}` }, { status: 400 });
  }

  const clients = await getAllZernioClients(workspace.id);
  const client = keyId ? clients.find(c => c.keyId === keyId) : clients[0];
  if (!client) {
    return NextResponse.json({ error: "No Zernio API key configured. Go to Settings first." }, { status: 400 });
  }

  try {
    const profilesRes = await client.zernio.profiles.listProfiles();
    const profiles = profilesRes.data?.profiles ?? [];
    if (profiles.length === 0) {
      return NextResponse.json({ error: "No Zernio profiles found. Create one in your Zernio dashboard first." }, { status: 400 });
    }

    const profileId = profiles[0]._id!;
    const appUrl = getPublicAppUrl();
    const callbackUrl = `${appUrl}/dashboard/channels/callback`;

    const res = await client.zernio.connect.getConnectUrl({
      path: { platform },
      query: { profileId, redirect_url: callbackUrl },
    });

    if (!res.data?.authUrl) {
      return NextResponse.json({ error: "Failed to get connect URL" }, { status: 500 });
    }

    return NextResponse.json({ authUrl: res.data.authUrl });
  } catch (error) {
    console.error("Failed to get connect URL:", (error instanceof Error ? (error as Error).message : String(error)));
    return NextResponse.json({ error: `Connection failed: ${error instanceof Error ? error.message : String(error)}` }, { status: 500 });
  }
}
