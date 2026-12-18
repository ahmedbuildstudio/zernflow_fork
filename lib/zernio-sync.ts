/**
 * Single source of truth for Zernio account sync.
 *
 * Every saved Zernio key is queried, accounts are combined by real account id,
 * and each channel remembers the key that owns it. A failing/rate-limited key
 * is recorded but never prevents the other keys from syncing, and never causes
 * their channels to be deactivated. Publishing-only networks are saved too but
 * are excluded from DM inbox work.
 */

import { createServiceClient } from "@/lib/supabase/server";
import { createZernioClient, normalizeZernioError } from "@/lib/zernio-client";
import { isSupportedPlatform, platformLabel, supportsDmAutomation } from "@/lib/platforms";
import { ensureWebhookRegistered, getOrCreateWorkspaceWebhookSecret } from "@/lib/zernio-webhook";
import { backfillInboxConversations } from "@/lib/inbox-sync";
import { getAllZernioClients, listAllZernioAccounts, markZernioKeyStatus, type ZernioAccount } from "@/lib/zernio-keys";
import { normalizeChannelLabels } from "@/lib/channel-view";
import { getPublicAppUrl } from "@/lib/public-url";

export type ZernioKeySyncStatus = {
  keyId: string;
  label: string | null;
  status: "active" | "invalid" | "rate_limited";
  accountCount: number;
  error: string | null;
};

/** A per-account problem. Messages never contain API keys or credentials. */
export type ZernioSyncIssue = {
  platform: string;
  platformName: string;
  accountName: string | null;
  keyLabel: string | null;
  message: string;
};

export type ZernioSyncResult = {
  hasKeys: boolean;
  channels: ReturnType<typeof normalizeChannelLabels>;
  synced: {
    created: number;
    updated: number;
    deactivated: number;
    conversationsImported: number;
    skipped: ZernioSyncIssue[];
    failed: ZernioSyncIssue[];
    keyStatuses: ZernioKeySyncStatus[];
    keyErrors: ZernioKeySyncStatus[];
  };
};

type OwnedAccount = ZernioAccount & {
  __keyId: string;
  __keyLabel: string | null;
};

function errorStatus(message: string): "invalid" | "rate_limited" {
  return /rate|limit|429|too many/i.test(message) ? "rate_limited" : "invalid";
}

function accountName(account: Pick<ZernioAccount, "displayName" | "username">): string | null {
  return account.displayName || account.username || null;
}

function issue(
  platform: string | undefined,
  account: Pick<ZernioAccount, "displayName" | "username"> | null,
  keyLabel: string | null,
  message: string
): ZernioSyncIssue {
  const name = platform || "unknown platform";
  return {
    platform: name,
    platformName: platformLabel(name),
    accountName: account ? accountName(account) : null,
    keyLabel,
    message,
  };
}

export async function syncWorkspaceChannels(
  workspaceId: string,
  options?: {
    /** @deprecated Legacy workspace column fallback. Not used; Zernio keys are managed in Settings. */
    fallbackKey?: string | null;
    appUrl?: string;
  }
): Promise<ZernioSyncResult> {
  const supabase = await createServiceClient();
  const appUrl = options?.appUrl || getPublicAppUrl();

  const clients = await getAllZernioClients(workspaceId);
  const fallbackKey = options?.fallbackKey?.trim();
  if (fallbackKey && !clients.some((c) => c.apiKey === fallbackKey)) {
    clients.push({
      keyId: "legacy",
      label: "Legacy key",
      apiKey: fallbackKey,
      zernio: createZernioClient(fallbackKey),
    });
  }

  const empty = (): ZernioSyncResult => ({
    hasKeys: clients.length > 0,
    channels: [],
    synced: {
      created: 0,
      updated: 0,
      deactivated: 0,
      conversationsImported: 0,
      skipped: [],
      failed: [],
      keyStatuses: [],
      keyErrors: [],
    },
  });

  if (clients.length === 0) return empty();

  const { data: existingChannels } = await (supabase as any)
    .from("channels")
    .select("*")
    .eq("workspace_id", workspaceId);
  const existingByLateId = new Map<string, any>(
    ((existingChannels ?? []) as any[]).map((c) => [c.late_account_id, c])
  );

  // Combine accounts from *all* keys. First key to see an account owns it;
  // the unique (workspace_id, late_account_id) constraint means one row per
  // real account, which is the correct representation even if two keys see it.
  const accountsByLateId = new Map<string, OwnedAccount>();
  const keyStatuses: ZernioKeySyncStatus[] = [];
  const keyErrors: ZernioKeySyncStatus[] = [];
  const failed: ZernioSyncIssue[] = [];
  const skipped = new Map<string, ZernioSyncIssue>();
  let conversationsImported = 0;

  for (const client of clients) {
    let accounts: ZernioAccount[];
    try {
      accounts = await listAllZernioAccounts(client.zernio);
      if (client.keyId !== "legacy") {
        await markZernioKeyStatus(workspaceId, client.keyId, "active", null);
      }
      keyStatuses.push({
        keyId: client.keyId,
        label: client.label,
        status: "active",
        accountCount: accounts.length,
        error: null,
      });
    } catch (err) {
      const normalized = normalizeZernioError(err);
      const message = normalized.message;
      const status = errorStatus(message);
      if (client.keyId !== "legacy") {
        await markZernioKeyStatus(workspaceId, client.keyId, status, message.slice(0, 500));
      }
      const entry: ZernioKeySyncStatus = {
        keyId: client.keyId,
        label: client.label,
        status,
        accountCount: 0,
        error: message,
      };
      keyStatuses.push(entry);
      keyErrors.push(entry);
      failed.push(issue(undefined, null, client.label, `Could not list accounts: ${message}`));
      // Critical: do not let this key stop the remaining keys.
      continue;
    }

    // Webhook registration is per key/profile; best effort only.
    try {
      const secret = await getOrCreateWorkspaceWebhookSecret(supabase, workspaceId);
      await ensureWebhookRegistered(client.zernio, {
        appUrl,
        secret,
        events: ["message.received", "comment.received"],
      });
    } catch (err) {
      console.error("[zernio-sync] webhook registration failed for key", client.keyId, "status", (err as any)?.status ?? "unknown");
    }

    const seenIds = new Set<string>();
    for (const account of accounts) {
      if (!account?._id) continue;
      seenIds.add(account._id);
      if (!isSupportedPlatform(account.platform)) {
        skipped.set(
          account.platform || "unknown platform",
          issue(
            account.platform,
            account,
            client.label,
            account.platform
              ? `${platformLabel(account.platform)} is not a supported ZernFlow channel platform.`
              : "Zernio returned an account without a platform."
          )
        );
        continue;
      }
      if (!accountsByLateId.has(account._id)) {
        accountsByLateId.set(account._id, {
          ...account,
          __keyId: client.keyId,
          __keyLabel: client.label,
        });
      }
    }

    // Inbox backfill is a DM operation: publishing-only channels have no DMs.
    try {
      const { data: activeChannels } = await (supabase as any)
        .from("channels")
        .select("id, late_account_id, platform")
        .eq("workspace_id", workspaceId)
        .eq("is_active", true);
      const scopedChannels = ((activeChannels ?? []) as any[]).filter(
        (c) => seenIds.has(c.late_account_id) && supportsDmAutomation(c.platform)
      );
      const { imported, diagnostics } = await backfillInboxConversations({
        supabase,
        zernio: client.zernio,
        workspaceId,
        channels: scopedChannels,
      });
      conversationsImported += imported;
      for (const diagnostic of diagnostics) {
        if (diagnostic.error) console.error(`[zernio-sync] inbox channel=${diagnostic.channelId} error=${diagnostic.error}`);
      }
    } catch (err) {
      console.error("[zernio-sync] inbox backfill failed for key", client.keyId, "status", (err as any)?.status ?? "unknown");
    }
  }

  let created = 0;
  let updated = 0;
  for (const [lateAccountId, account] of accountsByLateId) {
    if (!isSupportedPlatform(account.platform)) continue;

    const patch: any = {
      platform: account.platform,
      username: account.username || null,
      display_name: account.displayName || account.username || null,
      profile_picture: account.profilePicture || null,
      is_active: true,
    };
    if (account.__keyId !== "legacy") patch.zernio_key_id = account.__keyId;

    const existing = existingByLateId.get(lateAccountId) as any;
    if (existing) {
      const changed = Object.keys(patch).some((key) => existing[key] !== patch[key]);
      if (!changed) continue;
      const { error } = await (supabase as any).from("channels").update(patch).eq("id", existing.id);
      if (error) {
        failed.push(issue(account.platform, account, account.__keyLabel, `Could not update channel: ${error.message}`));
        continue;
      }
      updated++;
    } else {
      const { error } = await (supabase as any).from("channels").insert({
        workspace_id: workspaceId,
        platform: account.platform,
        late_account_id: lateAccountId,
        ...patch,
      });
      if (error) {
        failed.push(issue(account.platform, account, account.__keyLabel, `Could not save channel: ${error.message}`));
        continue;
      }
      created++;
    }
  }

  // Only deactivate when every key synced successfully. If any key failed we
  // do not know its accounts, so deactivating would hide valid channels.
  let deactivated = 0;
  if (keyErrors.length === 0) {
    for (const channel of (existingChannels ?? []) as any[]) {
      if (!accountsByLateId.has(channel.late_account_id) && channel.is_active) {
        const { error } = await (supabase as any).from("channels").update({ is_active: false }).eq("id", channel.id);
        if (!error) deactivated++;
      }
    }
  }

  // Prefer the joined key label; fall back to a plain select if the relation
  // is unavailable in an older database.
  const labeled = await (supabase as any)
    .from("channels")
    .select("*, workspace_zernio_keys(label)")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false });

  let channelRows: any[];
  if (!labeled.error) {
    channelRows = labeled.data ?? [];
  } else {
    const plain = await (supabase as any)
      .from("channels")
      .select("*")
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false });
    channelRows = plain.data ?? [];
  }

  return {
    hasKeys: true,
    channels: normalizeChannelLabels(channelRows),
    synced: {
      created,
      updated,
      deactivated,
      conversationsImported,
      skipped: [...skipped.values()],
      failed,
      keyStatuses,
      keyErrors,
    },
  };
}
