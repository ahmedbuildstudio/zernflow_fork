import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import type { FlowExecutionContext, AiResponseNodeData } from "../types";
import { supportsDmAutomation } from "@/lib/platforms";
import { generateText, createGateway } from "ai";
import { getDecryptedAiProvider, normalizeBaseUrl } from "@/lib/ai-provider";
import { getZernioClientForChannel } from "@/lib/zernio-keys";

// Halt the run: continuing would let a downstream Send Message deliver the
// literal "{{ai_response}}" token to the contact (same pause mechanism as
// humanTakeover, but the session is cancelled rather than completed).
async function cancelRun(
  supabase: SupabaseClient<Database>,
  sessionId: string
): Promise<"pause"> {
  await supabase
    .from("flow_sessions")
    .update({ status: "cancelled" })
    .eq("id", sessionId);
  return "pause";
}

async function generateWithOpenAICompatible(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  systemPrompt: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
  temperature: number;
  maxTokens: number;
}): Promise<string> {
  const url = normalizeBaseUrl(opts.baseUrl) + "/chat/completions";
  const res = await fetch(url, {
    method: "POST",
    signal: AbortSignal.timeout(20000),
    headers: {
      "Authorization": `Bearer ${opts.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: opts.model || "auto",
      messages: [
        { role: "system", content: opts.systemPrompt || "You are a helpful customer support agent." },
        ...opts.messages,
      ],
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxTokens ?? 500,
    }),
  });

  if (!res.ok) {
    throw new Error(`AI provider returned HTTP ${res.status}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  // Some providers return array content parts
  if (Array.isArray(content)) {
    return content.map((p: any) => (typeof p === "string" ? p : p?.text || "")).join("");
  }
  throw new Error("AI provider returned no message content");
}

export async function executeAiResponse(
  supabase: SupabaseClient<Database>,
  data: AiResponseNodeData,
  context: FlowExecutionContext,
  sessionId: string
) {
  // Resolve Zernio client for this channel (multi-key aware)
  const zernioCtx = await getZernioClientForChannel(context.workspaceId, context.channelId);
  if (!zernioCtx) {
    console.error(`[flow] AI response stopped: channel key unavailable flow=${context.flowId} channel=${context.channelId}`);
    return cancelRun(supabase, sessionId);
  }
  const zernio = zernioCtx.zernio;

  // Resolve late_account_id from channel if not in context
  let lateAccountId = context.lateAccountId;
  if (!lateAccountId) {
    const { data: channel } = await supabase
      .from("channels")
      .select("late_account_id, platform")
      .eq("id", context.channelId)
      .single();

    if (!channel || !supportsDmAutomation(channel.platform)) {
      if (!channel) console.error("No channel found for id:", context.channelId);
      return cancelRun(supabase, sessionId);
    }
    lateAccountId = channel.late_account_id;
    if (!context.platform) {
      context.platform = channel.platform as FlowExecutionContext["platform"];
    }
  }

  // Resolve late_conversation_id from conversation if not in context
  let lateConversationId = context.lateConversationId;
  if (!lateConversationId) {
    const { data: conversation } = await supabase
      .from("conversations")
      .select("late_conversation_id")
      .eq("id", context.conversationId)
      .single();

    if (!conversation?.late_conversation_id) {
      console.error("No late_conversation_id found for conversation:", context.conversationId);
      return cancelRun(supabase, sessionId);
    }
    lateConversationId = conversation.late_conversation_id;
  }

  // Fetch last N messages from the conversation for context
  const contextMessages = data.contextMessages || 10;
  const { data: recentMessages } = await supabase
    .from("messages")
    .select("direction, text")
    .eq("conversation_id", context.conversationId)
    .order("created_at", { ascending: false })
    .limit(contextMessages);

  // Build messages array for the AI
  const aiMessages: Array<{ role: "user" | "assistant"; content: string }> = [];

  if (recentMessages && recentMessages.length > 0) {
    // Reverse to get chronological order (oldest first)
    const chronological = [...recentMessages].reverse();
    for (const msg of chronological) {
      if (!msg.text) continue;
      aiMessages.push({
        role: msg.direction === "inbound" ? "user" : "assistant",
        content: msg.text,
      });
    }
  }
  // Webhook inbound messages are not always mirrored into the local messages
  // table before a delayed flow resumes. Keep the actual triggering DM in the
  // model input so it answers the prospect instead of asking for context.
  const inboundText = context.incomingMessage.text?.trim() || context.variables?.message?.trim();
  if (inboundText && aiMessages[aiMessages.length - 1]?.content !== inboundText) {
    aiMessages.push({ role: "user", content: inboundText });
  }

  try {
    if (context.dryRun) {
      context.variables = { ...(context.variables ?? {}), ai_response: "[dry-run] AI reply would be generated here" };
      console.info(`[flow-dry-run] AI node produced output flow=${context.flowId} placeholder_guard=passed`);
      console.info(`[flow-dry-run] would send AI reply flow=${context.flowId} text=redacted-dry-run-reply`);
      return;
    }
    const provider = await getDecryptedAiProvider(context.workspaceId);
    const nodeModel = (data.model || "").trim();
    const useDefault = !nodeModel || nodeModel === "__default__" || nodeModel.toLowerCase() === "use default";
    const resolvedModel = useDefault ? (provider?.defaultModel || "auto") : nodeModel;

    let text: string;

    if (provider?.hasCustomProvider && provider.baseUrl && provider.apiKey) {
      // Custom OpenAI-compatible provider
      let lastError: unknown;
      let generated: string | undefined;
      for (let attempt = 1; attempt <= 2; attempt++) {
        try {
          generated = await generateWithOpenAICompatible({
            baseUrl: provider.baseUrl,
            apiKey: provider.apiKey,
            model: resolvedModel || "auto",
            systemPrompt: data.systemPrompt || "You are a helpful customer support agent.",
            messages: aiMessages,
            temperature: data.temperature ?? 0.7,
            maxTokens: data.maxTokens ?? 500,
          });
          break;
        } catch (error) {
          lastError = error;
          if (attempt === 2 || (error instanceof Error && /HTTP 4\d\d/.test(error.message))) break;
          console.warn(`[flow] AI provider attempt ${attempt} failed flow=${context.flowId}; retrying once`);
        }
      }
      if (!generated) throw lastError ?? new Error("AI provider returned no reply");
      text = generated;
    } else {
      // Legacy behavior: Vercel AI Gateway / env
      const model = resolvedModel && resolvedModel !== "auto" ? resolvedModel : (data.model || "openai/gpt-4o-mini");
      // If user selected "Use default (auto)" in legacy mode, keep old default model.
      const legacyModel = useDefault ? "openai/gpt-4o-mini" : model;
      const aiGatewayKey = provider?.apiKey || process.env.AI_GATEWAY_API_KEY;
      const gw = createGateway({ apiKey: aiGatewayKey || undefined });
      const result = await generateText({
        model: gw(legacyModel),
        system: data.systemPrompt || "You are a helpful customer support agent.",
        messages: aiMessages,
        temperature: data.temperature ?? 0.7,
        maxOutputTokens: data.maxTokens ?? 500,
      });
      text = result.text;
    }

    // Expose the generated text to downstream nodes as {{ai_response}}
    context.variables = { ...(context.variables ?? {}), ai_response: text };

    if (data.sendDirectly !== false) {
      if (text.includes("[BOOKING LINK]")) {
        console.error(`[flow] AI response blocked flow=${context.flowId}: system prompt still contains [BOOKING LINK] placeholder`);
        return cancelRun(supabase, sessionId);
      }
      // Send via Zernio REST API (same pattern as executeSendMessage)
      const response = await zernio.messages.sendInboxMessage({
        path: { conversationId: lateConversationId },
        body: { accountId: lateAccountId, message: text },
      });

      // Store outbound message
      await supabase.from("messages").insert({
        conversation_id: context.conversationId,
        direction: "outbound",
        text,
        attachments: null,
        sent_by_flow_id: context.flowId,
        sent_by_node_id: null,
        platform_message_id: response.data?.data?.messageId || null,
        status: "sent",
      });

      await supabase.from("analytics_events").insert({
        workspace_id: context.workspaceId,
        flow_id: context.flowId,
        contact_id: context.contactId,
        event_type: "message_sent",
      });
    }
  } catch (error) {
    console.error("Failed to generate or send AI response:", (error instanceof Error ? (error as Error).message : String(error)));

    await supabase.from("messages").insert({
      conversation_id: context.conversationId,
      direction: "outbound",
      text: "[AI response failed]",
      sent_by_flow_id: context.flowId,
      status: "failed",
    });

    await supabase.from("analytics_events").insert({
      workspace_id: context.workspaceId,
      flow_id: context.flowId,
      contact_id: context.contactId,
      event_type: "message_failed",
      metadata: { error: error instanceof Error ? error.message : "Unknown error" },
    });

    return cancelRun(supabase, sessionId);
  }
}
