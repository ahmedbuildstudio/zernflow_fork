import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getZernioClientForChannel, listAllZernioAccounts } from "@/lib/zernio-keys";
import { isInvalidZernioTokenError, zernioErrorText } from "@/lib/zernio-health";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;
    const { data: membership } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", user.id).limit(1).single();
    if (!membership) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    const ctx = await getZernioClientForChannel(membership.workspace_id, id);
    if (!ctx) return NextResponse.json({ error: "No usable Zernio key is assigned to this channel" }, { status: 400 });
    const accounts = await listAllZernioAccounts(ctx.zernio);
    const healthy = accounts.some((account) => account._id === ctx.lateAccountId);
    if (!healthy) return NextResponse.json({ healthy: false, error: "Zernio did not return this channel account" }, { status: 502 });
    const admin = await createServiceClient();
    await admin.from("channels").update({ needs_reconnect: false, reconnect_reason: null, is_active: true }).eq("id", id).eq("workspace_id", membership.workspace_id);
    return NextResponse.json({ healthy: true, keyId: ctx.keyId });
  } catch (error) {
    const invalid = isInvalidZernioTokenError(error);
    if (invalid) {
      const { id } = await params;
      const admin = await createServiceClient();
      await admin.from("channels").update({ needs_reconnect: true, reconnect_reason: zernioErrorText(error), is_active: false }).eq("id", id);
    }
    return NextResponse.json({ healthy: false, error: invalid ? "Zernio rejected the channel token; reconnect this account." : zernioErrorText(error) }, { status: invalid ? 409 : 502 });
  }
}
