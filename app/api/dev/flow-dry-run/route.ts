import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createServiceClient } from "@/lib/supabase/server";
import { matchTrigger } from "@/lib/flow-engine/trigger-matcher";
import { executeFlow } from "@/lib/flow-engine/engine";

/** Disabled unless explicitly enabled; never expose this endpoint in production by default. */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === "production" && process.env.FLOW_DRY_RUN_ENABLED !== "true") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const expected = process.env.FLOW_DRY_RUN_SECRET;
  if (!expected || request.headers.get("x-flow-dry-run-secret") !== expected) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const flowId = typeof body.flowId === "string" ? body.flowId : null;
  const supabase = await createServiceClient();
  const flowQuery = flowId
    ? supabase.from("flows").select("id,workspace_id,status").eq("id", flowId).single()
    : supabase.from("flows").select("id,workspace_id,status").eq("name", "Cold DM Reply Flow (imported)").eq("status", "published").order("updated_at", { ascending: false }).limit(1).single();
  const { data: flow, error: flowError } = await flowQuery;
  if (flowError || !flow || flow.status !== "published") return NextResponse.json({ error: "Published flow not found" }, { status: 404 });

  const { data: channel } = await supabase.from("channels").select("id,late_account_id,platform").eq("workspace_id", flow.workspace_id).eq("platform", "instagram").eq("is_active", true).order("updated_at", { ascending: false }).limit(1).single();
  if (!channel) return NextResponse.json({ error: "Active Instagram channel not found" }, { status: 404 });
  const { data: conversation } = await supabase.from("conversations").select("id,contact_id,late_conversation_id").eq("channel_id", channel.id).limit(1).single();
  if (!conversation) return NextResponse.json({ error: "No existing conversation available for dry run" }, { status: 409 });

  console.info(`[flow-dry-run] start flow=${flow.id} channel=${channel.id} conversation=${conversation.id}`);
  const trigger = await matchTrigger(supabase, {
    channelId: channel.id,
    workspaceId: flow.workspace_id,
    conversationId: conversation.id,
    message: { text: "help", sender: { id: "dry-run-sender" } },
    isFirstMessage: false,
  });
  if (!trigger) return NextResponse.json({ matched: false, error: "No trigger matched" }, { status: 422 });
  console.info(`[flow-dry-run] trigger matched trigger=${trigger.id} type=${trigger.type}`);
  await executeFlow(supabase, {
    triggerId: trigger.id,
    flowId: flow.id,
    channelId: channel.id,
    contactId: conversation.contact_id,
    conversationId: conversation.id,
    workspaceId: flow.workspace_id,
    incomingMessage: { text: "help", sender: { id: "dry-run-sender" } },
    lateConversationId: conversation.late_conversation_id || undefined,
    lateAccountId: channel.late_account_id,
    platform: "instagram",
    dryRun: true,
  });
  console.info(`[flow-dry-run] complete flow=${flow.id}`);
  return NextResponse.json({ ok: true, dryRun: true, flowId: flow.id, channelId: channel.id, triggerId: trigger.id, requestId: randomUUID() });
}
