import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { supportsDmAutomation } from "@/lib/platforms";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = (await params).id;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { data: membership } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", user.id).limit(1).single();
    if (!membership) return NextResponse.json({ error: "No workspace" }, { status: 404 });
    // scheduled_jobs is intentionally service-role-only (migration 00017).
    // Keep authentication and workspace authorization on the cookie client,
    // then perform the complete queue transaction with the server-only client.
    const admin = await createServiceClient();
    const body = await request.json().catch(() => ({}));
    const { data: broadcast, error: broadcastError } = await admin.from("broadcasts").select("*").eq("id", id).eq("workspace_id", membership.workspace_id).maybeSingle();
    if (broadcastError) return NextResponse.json({ error: broadcastError.message }, { status: 500 });
    if (!broadcast) return NextResponse.json({ error: "Broadcast not found" }, { status: 404 });
    const content = body.messageContent || broadcast.message_content || {};
    if (!String(content.text || "").trim()) return NextResponse.json({ error: "Message cannot be empty" }, { status: 400 });
    const { data: channels, error: channelError } = await admin.from("channels").select("id, platform").eq("workspace_id", membership.workspace_id).eq("is_active", true);
    if (channelError) return NextResponse.json({ error: channelError.message }, { status: 500 });
    const dmChannels = (channels || []).filter((c) => supportsDmAutomation(c.platform));
    if (dmChannels.length === 0) return NextResponse.json({ error: "No active DM-capable channel is connected. Connect a channel before sending a broadcast." }, { status: 400 });
    const { data: contacts, error: contactsError } = await admin.from("contacts").select("id").eq("workspace_id", membership.workspace_id).eq("is_subscribed", true);
    if (contactsError) return NextResponse.json({ error: contactsError.message }, { status: 500 });
    const contactIds = (contacts || []).map((c) => c.id);
    if (contactIds.length === 0) return NextResponse.json({ error: "No subscribed contacts are available for this broadcast." }, { status: 400 });
    const { data: links, error: linksError } = await admin.from("contact_channels").select("contact_id, channel_id").in("contact_id", contactIds).in("channel_id", dmChannels.map((c) => c.id));
    if (linksError) return NextResponse.json({ error: linksError.message }, { status: 500 });
    if (!links?.length) return NextResponse.json({ error: "No subscribed contacts are connected to an active DM channel." }, { status: 400 });
    const recipients = links.map((link) => ({ broadcast_id: id, contact_id: link.contact_id, channel_id: link.channel_id, status: "pending" }));
    const { data: inserted, error: recipientError } = await admin.from("broadcast_recipients").insert(recipients).select("id");
    if (recipientError) return NextResponse.json({ error: recipientError.message }, { status: 500 });
    const jobs = (inserted || []).map((row) => ({ type: "send_broadcast", payload: { broadcastId: id, recipientId: row.id }, run_at: new Date().toISOString() }));
    const { error: jobError } = await admin.from("scheduled_jobs").insert(jobs);
    if (jobError) return NextResponse.json({ error: jobError.message }, { status: 500 });
    const { data: updated, error: updateError } = await admin.from("broadcasts").update({ status: "sending", message_content: content, total_recipients: recipients.length }).eq("id", id).select().single();
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
    console.info(`[broadcast] queued broadcast=${id} recipients=${recipients.length} jobs=${jobs.length}`);
    return NextResponse.json({ ok: true, totalRecipients: recipients.length, broadcast: updated });
  } catch (error) {
    console.error("[broadcast] send route failed:", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to send broadcast" }, { status: 500 });
  }
}
