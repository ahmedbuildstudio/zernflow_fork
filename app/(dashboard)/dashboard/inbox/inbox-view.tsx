"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { MessageSquare, RefreshCw, User } from "lucide-react";
import { ConversationList } from "@/components/inbox/conversation-list";
import { MessageThread } from "@/components/inbox/message-thread";
import { ContactPanel } from "@/components/inbox/contact-panel";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { supportsDmAutomation } from "@/lib/platforms";
import type { Database } from "@/lib/types/database";

type Conversation = Database["public"]["Tables"]["conversations"]["Row"] & {
  contacts: Database["public"]["Tables"]["contacts"]["Row"] | null;
  messages?: Array<{ created_at: string; direction: string }>;
  lastIncomingAt?: string | null;
};
type Message = Database["public"]["Tables"]["messages"]["Row"];


async function readJson(res: Response) {
  const text = await res.text();
  if (!text) return {} as any;
  try { return JSON.parse(text); } catch {
    return { error: text.slice(0, 200) || 'Request failed (' + res.status + ')' };
  }
}
export function InboxView({
  conversations,
  workspaceId,
}: {
  conversations: Conversation[];
  workspaceId: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [showContactPanel, setShowContactPanel] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [conversationItems, setConversationItems] = useState(conversations);
  const [refreshing, setRefreshing] = useState(false);
  // Date/time rendering must be deferred until hydration; a server and browser
  // clock/locale can otherwise produce React error #418.
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  useEffect(() => setLastUpdated(new Date()), []);

  const refreshConversations = useCallback(async () => {
    setRefreshing(true);
    setSyncError(null);
    try {
      const syncRes = await fetch("/api/v1/channels/sync", { method: "POST", cache: "no-store" });
      const syncData = await readJson(syncRes);
      if (!syncRes.ok) throw new Error(syncData.error || "Zernio inbox refresh failed");
      const channelFailures = syncData?.synced?.failed ?? [];
      if (channelFailures.length) {
        setSyncError(`${channelFailures.length} channel refresh${channelFailures.length === 1 ? "" : "es"} failed: ${channelFailures.map((f: any) => f.message).join("; ")}`);
      }
      const supabase = createClient();
      const { data, error } = await supabase
        .from("conversations")
        .select("*, contacts(*, contact_channels(*)), messages(created_at, direction)")
        .eq("workspace_id", workspaceId)
        .order("last_message_at", { ascending: false, nullsFirst: false })
        .limit(1000);
      if (error) throw error;
      const next = ((data || []) as Conversation[]).map((c) => ({
        ...c,
        lastIncomingAt: c.messages?.filter((m) => m.direction === "inbound").sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0]?.created_at ?? null,
      })).filter((c) => supportsDmAutomation(c.platform));
      setConversationItems(next);
      setSelected((current) => current ? next.find((c) => c.id === current.id) || null : null);
      setLastUpdated(new Date());
    } catch (error) {
      setSyncError(error instanceof Error ? error.message : "Failed to refresh inbox");
    } finally {
      setRefreshing(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    const timer = window.setInterval(refreshConversations, 20000);
    return () => window.clearInterval(timer);
  }, [refreshConversations]);

  // Imports conversations that already exist in Zernio (e.g. from before the
  // webhook was registered), then refreshes the server-rendered list.
  async function handleSyncConversations() {
    setSyncing(true);
    setSyncError(null);
    try {
      const res = await fetch("/api/v1/channels/sync", { method: "POST" });
      const data = await readJson(res);
      if (!res.ok || data.error) {
        setSyncError(data.error || "Sync failed");
        return;
      }
      router.refresh();
    } catch {
      setSyncError("Failed to sync. Check your connection.");
    } finally {
      setSyncing(false);
    }
  }

  // Keep selected conversation in sync when conversation list updates
  const handleSelect = useCallback((c: Conversation) => {
    setSelected(c);
  }, []);

  // Load messages when a conversation is selected
  useEffect(() => {
    if (!selected) {
      setMessages([]);
      return;
    }

    async function loadMessages() {
      setLoadingMessages(true);
      try {
        const res = await fetch(
          `/api/v1/messages?conversationId=${selected!.id}`
        );
        if (res.ok) {
          const data = await readJson(res);
          setMessages(Array.isArray(data) ? data : []);
        } else {
          console.error("Failed to load messages:", res.status);
          setMessages([]);
        }
      } catch (err) {
        console.error("Failed to load messages:", (err instanceof Error ? (err as Error).message : String(err)));
        setMessages([]);
      } finally {
        setLoadingMessages(false);
      }

      // Mark as read
      if (selected!.unread_count > 0) {
        const supabase = createClient();
        await supabase
          .from("conversations")
          .update({ unread_count: 0 })
          .eq("id", selected!.id);
      }
    }

    loadMessages();
  }, [selected?.id]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center justify-between border-b border-border px-6 py-3">
        <div>
          <h1 className="text-lg font-semibold">Inbox</h1>
          <p className="text-xs text-muted-foreground">{lastUpdated ? `Last updated ${lastUpdated.toLocaleTimeString()}` : "Last updated —"}</p>
        </div>
        <button onClick={refreshConversations} disabled={refreshing} className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:bg-accent disabled:opacity-50">
          <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
          {refreshing ? "Refreshing..." : "Refresh"}
        </button>
      </div>
      <div className="flex min-h-0 flex-1">
      {/* Left panel: Conversation list */}
      <div className="w-80 flex-shrink-0">
        <ConversationList
          conversations={conversationItems}
          workspaceId={workspaceId}
          selectedId={selected?.id ?? null}
          onSelect={handleSelect}
        />
      </div>

      {/* Center panel: Message thread */}
      <div className="flex min-h-0 flex-1 flex-col">
        {/* Toggle contact panel button */}
        {selected && !showContactPanel && (
          <div className="flex shrink-0 justify-end border-b border-border px-2 py-1">
            <button
              onClick={() => setShowContactPanel(true)}
              className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
              aria-label="Show contact info"
            >
              <User className="h-3.5 w-3.5" />
              Contact info
            </button>
          </div>
        )}
        <div className="min-h-0 flex-1">
          {conversationItems.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <MessageSquare className="h-10 w-10 text-muted-foreground/40" />
              <p className="mt-3 text-sm font-medium text-muted-foreground">
                No conversations yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground/70">
                If you already have conversations in Zernio, sync them to bring
                them into your inbox.
              </p>
              <button
                onClick={handleSyncConversations}
                disabled={syncing}
                className="mt-4 inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-50"
              >
                <RefreshCw className={cn("h-4 w-4", syncing && "animate-spin")} />
                {syncing ? "Syncing..." : "Sync conversations"}
              </button>
              {syncError && (
                <p className="mt-2 text-xs text-destructive">{syncError}</p>
              )}
            </div>
          ) : loadingMessages && selected ? (
            <div className="flex h-full items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted-foreground border-t-transparent" />
            </div>
          ) : (
            <MessageThread
              conversation={selected}
              messages={messages}
            />
          )}
        </div>
      </div>

      {/* Right panel: Contact info */}
      {showContactPanel && selected?.contact_id && (
        <ContactPanel
          contactId={selected.contact_id}
          workspaceId={workspaceId}
          onClose={() => setShowContactPanel(false)}
        />
      )}
      </div>
    </div>
  );
}
