import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getZernioClientForChannel } from "@/lib/zernio-keys";
import { zernioErrorDiagnostics } from "@/lib/zernio-client";
import { messagePreview } from "@/lib/message-preview";
import { supportsDmAutomation } from "@/lib/platforms";
import { isInvalidZernioTokenError, isMessagingWindowClosedError, zernioErrorText } from "@/lib/zernio-health";

function friendlyZernioError(error: unknown): string {
  const message = zernioErrorText(error);
  if (isInvalidZernioTokenError(error)) {
    return "Your social connection has expired. Please reconnect the account in Channels, then retry.";
  }
  return message || "Zernio could not send the message.";
}

/**
 * GET /api/v1/messages?conversationId=...
 *
 * Fetches messages from the Zernio API (source of truth) instead of a local mirror.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const conversationId = request.nextUrl.searchParams.get("conversationId");
  if (!conversationId) {
    return NextResponse.json({ error: "conversationId required" }, { status: 400 });
  }

  // Look up the Zernio conversation ID and workspace API key
  const { data: conversation } = await supabase
    .from("conversations")
    .select("late_conversation_id, workspace_id, channel_id, channels(late_account_id, platform)")
    .eq("id", conversationId)
    .single();

  if (!conversation?.late_conversation_id) {
    return NextResponse.json({ error: "Conversation not found or missing Zernio ID" }, { status: 404 });
  }

  const channel = conversation.channels as { late_account_id: string; platform: string } | null;
  if (!channel?.late_account_id || !supportsDmAutomation(channel.platform)) {
    return NextResponse.json({ error: "DM-capable channel not found" }, { status: 404 });
  }

  // Fetch messages from Zernio API
  try {
    const zctx = await getZernioClientForChannel(conversation.workspace_id, conversation.channel_id);
    if (!zctx) return NextResponse.json({ error: "Zernio key is unavailable for this channel" }, { status: 400 });
    const zernio = zctx.zernio;
    const res = await zernio.messages.getInboxConversationMessages({
      path: { conversationId: conversation.late_conversation_id },
      query: { accountId: channel.late_account_id },
    });

    // The Zernio endpoint returns { success, messages: [...] } — NOT { data }.
    const zernioMessages =
      (res.data as { messages?: unknown[] })?.messages ??
      (res.data as { data?: unknown[] })?.data ??
      [];

    // Map Zernio messages to the shape the inbox UI expects
    const messages = zernioMessages.map((m: any) => ({
      id: m.id,
      conversation_id: conversationId,
      direction: m.direction === "outbound" ? "outbound" : "inbound",
      text: m.text ?? m.message ?? null,
      attachments: m.attachments?.length ? m.attachments : null,
      quick_reply_payload: null,
      postback_payload: null,
      callback_data: null,
      platform_message_id: m.platformMessageId ?? null,
      sent_by_flow_id: null,
      sent_by_node_id: null,
      sent_by_user_id: null,
      status: "sent",
      created_at: m.sentAt ?? m.createdAt ?? new Date().toISOString(),
    }));

    return NextResponse.json(messages);
  } catch (error) {
    console.error("Failed to fetch messages from Zernio API:", (error instanceof Error ? (error as Error).message : String(error)));
    return NextResponse.json(
      { error: "Failed to fetch messages" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/v1/messages
 *
 * Sends a message via Zernio API. No local message storage — Zernio is the source of truth.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json();
  const { conversationId, text } = body;

  if (!conversationId || !text) {
    return NextResponse.json(
      { error: "conversationId and text required" },
      { status: 400 }
    );
  }

  // Get conversation with channel info
  const { data: conversation } = await supabase
    .from("conversations")
    .select("*, channels(*)")
    .eq("id", conversationId)
    .single();

  if (!conversation) {
    return NextResponse.json({ error: "Conversation not found" }, { status: 404 });
  }

  if (!conversation.late_conversation_id) {
    return NextResponse.json(
      { error: "No Zernio conversation ID linked to this conversation" },
      { status: 400 }
    );
  }

  const channel = conversation.channels as { late_account_id: string; platform: string } | null;
  if (!channel?.late_account_id || !supportsDmAutomation(channel.platform)) {
    return NextResponse.json({ error: "DM-capable channel not found or missing Zernio account ID" }, { status: 404 });
  }

  // Send via the key owned by this channel, then mirror the sent message.
  try {
    const zctx = await getZernioClientForChannel(conversation.workspace_id, conversation.channel_id);
    if (!zctx) return NextResponse.json({ error: "Zernio key is unavailable for this channel" }, { status: 400 });
    const zernio = zctx.zernio;
    const res = await zernio.messages.sendInboxMessage({
      path: { conversationId: conversation.late_conversation_id },
      body: { accountId: channel.late_account_id, message: text },
    });

    const messageId = (res.data as any)?.data?.messageId ?? null;
    const admin = await createServiceClient();
    await admin.from("channels").update({ needs_reconnect: false, reconnect_reason: null, is_active: true }).eq("id", conversation.channel_id);
    await admin.from("messages").insert({ conversation_id: conversationId, direction: "outbound", text, platform_message_id: messageId, sent_by_user_id: user.id, status: "sent" });

    // Update conversation's last message info (ZernFlow-specific metadata)
    await supabase
      .from("conversations")
      .update({
        last_message_at: new Date().toISOString(),
        last_message_preview: messagePreview(text),
      })
      .eq("id", conversationId);

    // Return a message-shaped response for the UI's optimistic update
    return NextResponse.json(
      {
        id: messageId ?? `sent-${Date.now()}`,
        conversation_id: conversationId,
        direction: "outbound",
        text,
        attachments: null,
        quick_reply_payload: null,
        postback_payload: null,
        callback_data: null,
        platform_message_id: messageId,
        sent_by_flow_id: null,
        sent_by_node_id: null,
        sent_by_user_id: user.id,
        status: "sent",
        created_at: new Date().toISOString(),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[message] raw Zernio send response:", JSON.stringify(zernioErrorDiagnostics(error)));
    const reason = friendlyZernioError(error);
    if (isMessagingWindowClosedError(error)) {
      return NextResponse.json(
        { error: "The 24-hour reply window has closed. You can reply again after this person messages you.", code: "MESSAGING_WINDOW_CLOSED" },
        { status: 422 }
      );
    }
    if (isInvalidZernioTokenError(error)) {
      const admin = await createServiceClient();
      await admin.from("channels").update({ needs_reconnect: true, reconnect_reason: reason, is_active: false }).eq("id", conversation.channel_id);
    }
    console.error("[message] send failed:", reason);
    return NextResponse.json(
      { error: reason, code: isInvalidZernioTokenError(error) ? "CHANNEL_RECONNECT_REQUIRED" : "ZERNIO_SEND_FAILED" },
      { status: isInvalidZernioTokenError(error) ? 409 : 502 }
    );
  }
}
