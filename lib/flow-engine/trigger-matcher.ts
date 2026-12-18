import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";

interface IncomingMessage {
  text?: string;
  postbackPayload?: string;
  quickReplyPayload?: string;
  sender?: { id: string };
}

type Trigger = Database["public"]["Tables"]["triggers"]["Row"];

export async function matchTrigger(
  supabase: SupabaseClient<Database>,
  {
    channelId,
    workspaceId,
    conversationId,
    message,
    isFirstMessage,
  }: {
    channelId: string;
    workspaceId: string;
    conversationId: string;
    message: IncomingMessage;
    /** Caller-known "first inbound message" signal; inbound messages are not
     * mirrored locally, so the legacy count query below always sees 0. */
    isFirstMessage?: boolean;
  }
): Promise<Trigger | null> {
  // Triggers with null channel_id are workspace-wide, NOT global: the flows
  // join must be pinned to the channel's workspace or one tenant's triggers
  // (and flows) would run on another tenant's channels.
  const { data: triggers } = await supabase
    .from("triggers")
    .select("*, flows!inner(status, workspace_id)")
    .or(`channel_id.eq.${channelId},channel_id.is.null`)
    .eq("is_active", true)
    .eq("flows.status", "published")
    .eq("flows.workspace_id", workspaceId)
    .order("priority", { ascending: false });

  if (!triggers || triggers.length === 0) {
    console.info(`[flow-trigger] no active published triggers workspace=${workspaceId} channel=${channelId}`);
    return null;
  }

  console.info(`[flow-trigger] matcher ran workspace=${workspaceId} channel=${channelId} candidates=${triggers.length} text=${message.text ? "present" : "empty"}`);
  // Priority order: postback > quick_reply > keyword > welcome > default
  // 1. Check postback triggers
  if (message.postbackPayload) {
    const match = triggers.find(
      (t) =>
        t.type === "postback" &&
        (t.config as { payload?: string })?.payload === message.postbackPayload
    );
    if (match) return match;
  }

  // 2. Check quick_reply triggers
  if (message.quickReplyPayload) {
    const match = triggers.find(
      (t) =>
        t.type === "quick_reply" &&
        (t.config as { payload?: string })?.payload ===
          message.quickReplyPayload
    );
    if (match) return match;
  }

  // 3. Check keyword triggers
  if (message.text) {
    const text = message.text.toLowerCase().trim();

    for (const trigger of triggers.filter((t) => t.type === "keyword" || (t.type === "comment_keyword" && (t.config as { alsoMatchInDms?: boolean })?.alsoMatchInDms === true))) {
      const config = trigger.config as {
        keywords?: Array<string | { value: string; matchType?: "exact" | "contains" | "startsWith" }>;
        matchType?: "exact" | "contains" | "startsWith";
      };

      if (!config.keywords) { console.info(`[flow-trigger] trigger=${trigger.id} type=${trigger.type} result=no-keywords`); continue; }

      for (const kw of config.keywords) {
        // Support both formats: plain string or { value, matchType } object
        const keyword = (typeof kw === "string" ? kw : kw.value).toLowerCase().trim();
        const normalizedText = text.replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
        const normalizedKeyword = keyword.replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
        const matchType =
          (typeof kw === "object" && kw.matchType) || config.matchType || "contains";

        const matched = matchType === "exact" ? normalizedText === normalizedKeyword : matchType === "startsWith" ? normalizedText.startsWith(normalizedKeyword) : normalizedText.includes(normalizedKeyword);
        console.info(`[flow-trigger] trigger=${trigger.id} type=${trigger.type} keyword=${normalizedKeyword} matchType=${matchType} matched=${matched}`);
        if (matched) { console.info(`[flow-trigger] keyword matched trigger=${trigger.id}`); return trigger; }
      }
    }
  }

  // 4. Check welcome trigger (first inbound message for this contact on this channel)
  let firstMessage = isFirstMessage;
  if (firstMessage === undefined) {
    const { count } = await supabase
      .from("messages")
      .select("*", { count: "exact", head: true })
      .eq("conversation_id", conversationId)
      .eq("direction", "inbound");
    firstMessage = count === 1;
  }

  if (firstMessage) {
    const welcomeTrigger = triggers.find((t) => t.type === "welcome");
    if (welcomeTrigger) { console.info(`[flow-trigger] welcome matched trigger=${welcomeTrigger.id} firstMessage=${!!firstMessage}`); return welcomeTrigger; }
  }

  // 5. Default trigger
  const defaultTrigger = triggers.find((t) => t.type === "default");
  if (defaultTrigger) console.info(`[flow-trigger] default matched trigger=${defaultTrigger.id}`);
  else console.info(`[flow-trigger] no trigger matched among published triggers workspace=${workspaceId}`);
  return defaultTrigger || null;
}
