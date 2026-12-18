import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { addWorkspaceZernioKey, markZernioKeyStatus, testZernioKey } from "@/lib/zernio-keys";
import { decryptSecret } from "@/lib/crypto";
import { syncWorkspaceChannels } from "@/lib/zernio-sync";
import { getPublicAppUrl } from "@/lib/public-url";

export const dynamic = "force-dynamic";

/**
 * POST /api/v1/channels/test-key
 * Legacy endpoint kept for backward compat: validates a Zernio API key,
 * stores it in workspace_zernio_keys (encrypted), and syncs channels from every key.
 */
export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    let body: { apiKey?: string; workspaceId?: string; label?: string } = {};
    try { body = JSON.parse(rawBody || "{}"); } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }
    const { apiKey, workspaceId, label } = body;

    if (!apiKey || typeof apiKey !== "string") {
      return NextResponse.json({ error: "apiKey is required" }, { status: 400 });
    }

    let accounts: any[];
    try {
      accounts = await testZernioKey(apiKey.trim());
    } catch (err) {
      const message = err instanceof Error ? err.message : "Invalid API key or connection error";
      return NextResponse.json({ error: message }, { status: 400 });
    }

    if (workspaceId) {
      const supabase = await createClient();
      const { data: existingKeys } = await (supabase as any)
        .from("workspace_zernio_keys")
        .select("*")
        .eq("workspace_id", workspaceId);

      let keyRow: any = null;
      for (const k of existingKeys || []) {
        try {
          if (decryptSecret(k.api_key_encrypted) === apiKey.trim()) {
            keyRow = k;
            break;
          }
        } catch {
          // Ignore rows that cannot be decrypted with the current secret.
        }
      }

      if (!keyRow) {
        keyRow = await addWorkspaceZernioKey(workspaceId, apiKey.trim(), label?.trim() || "Default key");
      } else {
        await markZernioKeyStatus(workspaceId, keyRow.id, "active", null);
      }

      let sync: Awaited<ReturnType<typeof syncWorkspaceChannels>> | null = null;
      let syncError: string | null = null;
      try {
        sync = await syncWorkspaceChannels(workspaceId, { appUrl: getPublicAppUrl() });
      } catch (err) {
        syncError = err instanceof Error ? err.message : "Channels sync failed after saving the key";
      }

      return NextResponse.json({ accounts, synced: sync?.synced ?? null, channels: sync?.channels ?? [], syncError });
    }

    return NextResponse.json({ accounts });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to validate key" }, { status: 500 });
  }
}
