import { createServiceClient } from "@/lib/supabase/server";
import { decryptSecret, encryptSecret, maskSecret } from "@/lib/crypto";

export type AiProviderConfig = {
  baseUrl: string | null;
  apiKeyEncrypted: string | null;
  apiKeyMasked: string | null;
  defaultModel: string;
  hasKey: boolean;
};

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

export async function getWorkspaceAiProvider(workspaceId: string): Promise<AiProviderConfig> {
  const supabase = await createServiceClient();
  const { data } = await (supabase as any)
    .from("workspace_ai_providers")
    .select("*")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (!data) {
    const { data: ws } = await supabase
      .from("workspaces")
      .select("ai_api_key")
      .eq("id", workspaceId)
      .single();
    const legacyKey = (ws as any)?.ai_api_key as string | null | undefined;
    if (legacyKey) {
      return { baseUrl: null, apiKeyEncrypted: legacyKey, apiKeyMasked: maskSecret(legacyKey), defaultModel: "auto", hasKey: true };
    }
    return { baseUrl: null, apiKeyEncrypted: null, apiKeyMasked: null, defaultModel: "auto", hasKey: false };
  }

  return {
    baseUrl: data.base_url,
    apiKeyEncrypted: data.api_key_encrypted,
    apiKeyMasked: maskSecret(data.api_key_encrypted),
    defaultModel: data.default_model || "auto",
    hasKey: !!data.api_key_encrypted,
  };
}

export async function getDecryptedAiProvider(workspaceId: string): Promise<{ baseUrl: string | null; apiKey: string | null; defaultModel: string; hasCustomProvider: boolean; }> {
  const supabase = await createServiceClient();
  const { data } = await (supabase as any)
    .from("workspace_ai_providers")
    .select("*")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  if (data) {
    return {
      baseUrl: data.base_url ? normalizeBaseUrl(data.base_url) : null,
      apiKey: decryptSecret(data.api_key_encrypted),
      defaultModel: data.default_model || "auto",
      hasCustomProvider: !!(data.base_url && data.api_key_encrypted),
    };
  }

  const { data: ws } = await supabase
    .from("workspaces")
    .select("ai_api_key")
    .eq("id", workspaceId)
    .single();
  const legacyKey = (ws as any)?.ai_api_key as string | null | undefined;
  if (legacyKey) {
    return { baseUrl: null, apiKey: decryptSecret(legacyKey), defaultModel: "auto", hasCustomProvider: false };
  }
  return { baseUrl: null, apiKey: null, defaultModel: "auto", hasCustomProvider: false };
}

export async function upsertWorkspaceAiProvider(workspaceId: string, input: {
  baseUrl?: string | null;
  apiKey?: string | null; // plaintext; undefined=no change; empty string=clear
  defaultModel?: string;
}) {
  const supabase = await createServiceClient();
  const existing = await (supabase as any)
    .from("workspace_ai_providers")
    .select("*")
    .eq("workspace_id", workspaceId)
    .maybeSingle();

  const update: any = { updated_at: new Date().toISOString() };
  if (input.baseUrl !== undefined) update.base_url = input.baseUrl ? normalizeBaseUrl(input.baseUrl) : null;
  if (input.defaultModel !== undefined) update.default_model = input.defaultModel || "auto";
  if (input.apiKey !== undefined) {
    if (input.apiKey === "") {
      update.api_key_encrypted = null;
      update.api_key_last4 = null;
    } else if (input.apiKey) {
      update.api_key_encrypted = encryptSecret(input.apiKey);
      update.api_key_last4 = input.apiKey.slice(-4);
    }
  }

  if (existing.data) {
    const { error } = await (supabase as any).from("workspace_ai_providers").update(update).eq("workspace_id", workspaceId);
    if (error) throw error;
  } else {
    const insert: any = {
      workspace_id: workspaceId,
      base_url: update.base_url ?? null,
      api_key_encrypted: update.api_key_encrypted ?? null,
      api_key_last4: update.api_key_last4 ?? null,
      default_model: update.default_model ?? "auto",
    };
    if (!insert.base_url && !insert.api_key_encrypted && insert.default_model === "auto") return;
    const { error } = await (supabase as any).from("workspace_ai_providers").insert(insert);
    if (error) throw error;
  }
}

export async function fetchProviderModels(baseUrl: string, apiKey: string): Promise<string[]> {
  const url = normalizeBaseUrl(baseUrl) + "/models";
  const res = await fetch(url, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Models request failed (${res.status}): ${text.slice(0, 200) || res.statusText}`);
  }
  const data = await res.json();
  const items = Array.isArray((data as any)?.data) ? (data as any).data : Array.isArray((data as any)?.models) ? (data as any).models : Array.isArray(data) ? data : [];
  const ids = items.map((m: any) => m?.id || m?.name || m?.model).filter((x: any): x is string => typeof x === "string") as string[];
  return Array.from(new Set<string>(ids)).sort((a,b)=>a.localeCompare(b));
}
