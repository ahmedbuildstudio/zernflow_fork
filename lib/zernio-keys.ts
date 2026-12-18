import { createServiceClient } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret, isEncrypted, maskSecret } from "@/lib/crypto";
import { createZernioClient, normalizeZernioError } from "@/lib/zernio-client";
import type { Zernio } from "@/lib/zernio-client";

export type WorkspaceZernioKeyRow = {
  id: string;
  workspace_id: string;
  label: string | null;
  api_key_encrypted: string;
  key_last4: string | null;
  status: string;
  last_error: string | null;
  last_tested_at: string | null;
  created_at: string;
  updated_at: string;
};

export type ZernioKeyPublic = {
  id: string;
  label: string | null;
  masked: string | null;
  last4: string | null;
  status: string;
  lastError: string | null;
  lastTestedAt: string | null;
  createdAt: string;
};

export type ZernioAccount = {
  _id?: string;
  platform?: string;
  username?: string;
  displayName?: string;
  profilePicture?: string | null;
  [key: string]: unknown;
};

function toPublic(row: WorkspaceZernioKeyRow): ZernioKeyPublic {
  const decrypted = decryptSecret(row.api_key_encrypted);
  const needsReadding = isEncrypted(row.api_key_encrypted) && !decrypted;
  return {
    id: row.id,
    label: row.label,
    masked: needsReadding ? null : maskSecret(row.api_key_encrypted),
    last4: row.key_last4 || (decrypted?.slice(-4) ?? null),
    status: needsReadding ? "needs_readding" : row.status || "active",
    lastError: needsReadding ? "This key was encrypted with an unavailable secret. Please re-add it." : row.last_error,
    lastTestedAt: row.last_tested_at,
    createdAt: row.created_at,
  };
}

/**
 * All Zernio keys are managed from Settings. This function only reads rows;
 * it never imports keys from environment variables or workspace legacy columns.
 */
export async function listWorkspaceZernioKeys(workspaceId: string): Promise<ZernioKeyPublic[]> {
  const supabase = await createServiceClient();
  const { data, error } = await (supabase as any)
    .from("workspace_zernio_keys")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return ((data as WorkspaceZernioKeyRow[] | null) || []).map(toPublic);
}

export async function getDecryptedZernioKeys(workspaceId: string): Promise<Array<{ id: string; label: string | null; apiKey: string; status: string }>> {
  const supabase = await createServiceClient();
  const { data } = await (supabase as any)
    .from("workspace_zernio_keys")
    .select("*")
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: true });
  const rows = (data as WorkspaceZernioKeyRow[] | null) || [];
  return rows
    .map((r) => ({ id: r.id, label: r.label, apiKey: decryptSecret(r.api_key_encrypted) || "", status: r.status || "active" }))
    .filter((r) => !!r.apiKey);
}

export async function addWorkspaceZernioKey(workspaceId: string, apiKey: string, label?: string | null) {
  const supabase = await createServiceClient();
  const trimmed = apiKey.trim();
  const encrypted = encryptSecret(trimmed);
  const key_last4 = trimmed.slice(-4);

  // Adding the same key twice should be idempotent: reactivate the existing row
  // instead of creating a duplicate that could confuse per-key ownership.
  const { data: existingRows } = await (supabase as any)
    .from("workspace_zernio_keys")
    .select("*")
    .eq("workspace_id", workspaceId);
  for (const row of (existingRows || []) as WorkspaceZernioKeyRow[]) {
    if (decryptSecret(row.api_key_encrypted) === trimmed) {
      const { data: updated, error } = await (supabase as any)
        .from("workspace_zernio_keys")
        .update({ label: label?.trim() || row.label, status: "active", last_error: null, updated_at: new Date().toISOString() })
        .eq("id", row.id)
        .select("*")
        .single();
      if (error) throw error;
      return toPublic(updated as WorkspaceZernioKeyRow);
    }
  }

  const { data, error } = await (supabase as any)
    .from("workspace_zernio_keys")
    .insert({ workspace_id: workspaceId, label: label?.trim() || null, api_key_encrypted: encrypted, key_last4, status: "active" })
    .select("*")
    .single();
  if (error) throw error;
  return toPublic(data as WorkspaceZernioKeyRow);
}

export async function deleteWorkspaceZernioKey(workspaceId: string, keyId: string) {
  const supabase = await createServiceClient();
  // Detach channels first so they can be re-owned by another key on next sync.
  await (supabase as any).from("channels").update({ zernio_key_id: null }).eq("workspace_id", workspaceId).eq("zernio_key_id", keyId);
  const { error } = await (supabase as any).from("workspace_zernio_keys").delete().eq("workspace_id", workspaceId).eq("id", keyId);
  if (error) throw error;
}

export async function markZernioKeyStatus(workspaceId: string, keyId: string, status: string, lastError?: string | null) {
  const supabase = await createServiceClient();
  await (supabase as any)
    .from("workspace_zernio_keys")
    .update({ status, last_error: lastError ?? null, last_tested_at: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq("workspace_id", workspaceId)
    .eq("id", keyId);
}

/**
 * Fetch every account visible to a key. The SDK returns all accounts when
 * page/limit are omitted, but some Zernio profiles still respond with a
 * pagination object; follow it so no accounts are silently dropped.
 */
export async function listAllZernioAccounts(zernio: Zernio): Promise<ZernioAccount[]> {
  const first = await zernio.accounts.listAccounts();
  const accounts: ZernioAccount[] = [...((first.data?.accounts ?? []) as ZernioAccount[])];

  const pagination = (first.data as any)?.pagination as
    | { page?: number; limit?: number; total?: number; pages?: number }
    | undefined;

  if (pagination) {
    const pageSize = pagination.limit || accounts.length || 100;
    const totalPages = pagination.pages ?? (pagination.total ? Math.ceil(pagination.total / pageSize) : 1);
    for (let page = 2; page <= totalPages; page++) {
      const res = await zernio.accounts.listAccounts({ query: { page, limit: pageSize } });
      accounts.push(...((res.data?.accounts ?? []) as ZernioAccount[]));
    }
  }

  const seen = new Set<string>();
  return accounts.filter((account) => {
    if (!account?._id) return false;
    if (seen.has(account._id)) return false;
    seen.add(account._id);
    return true;
  });
}

export async function testZernioKey(apiKey: string): Promise<ZernioAccount[]> {
  const zernio = createZernioClient(apiKey.trim());
  try {
    return await listAllZernioAccounts(zernio);
  } catch (err) {
    throw normalizeZernioError(err);
  }
}

export async function getZernioClientForChannel(workspaceId: string, channelId: string): Promise<{ zernio: ReturnType<typeof createZernioClient>; keyId: string | null; lateAccountId: string | null } | null> {
  const supabase = await createServiceClient();
  const { data: channel } = await supabase
    .from("channels")
    .select("id, late_account_id, zernio_key_id, workspace_id")
    .eq("id", channelId)
    .eq("workspace_id", workspaceId)
    .single();
  if (!channel) return null;

  const keys = await getDecryptedZernioKeys(workspaceId);
  if (keys.length === 0) return null;

  const ownerId = (channel as any).zernio_key_id as string | null;
  // Never silently send through another workspace key: account ownership is
  // channel-specific and a fallback can send from the wrong social account.
  const selected = ownerId ? keys.find((k) => k.id === ownerId) || null : null;
  if (!selected) return null;

  return { zernio: createZernioClient(selected.apiKey), keyId: selected.id, lateAccountId: (channel as any).late_account_id };
}

export async function getAllZernioClients(workspaceId: string): Promise<Array<{ keyId: string; label: string | null; apiKey: string; zernio: ReturnType<typeof createZernioClient> }>> {
  const keys = await getDecryptedZernioKeys(workspaceId);
  return keys.map((k) => ({ keyId: k.id, label: k.label, apiKey: k.apiKey, zernio: createZernioClient(k.apiKey) }));
}
