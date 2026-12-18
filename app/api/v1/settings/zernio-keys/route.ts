import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createServiceClient } from "@/lib/supabase/server";
import { addWorkspaceZernioKey, deleteWorkspaceZernioKey, listWorkspaceZernioKeys, testZernioKey } from "@/lib/zernio-keys";
import { normalizeZernioError } from "@/lib/zernio-client";
import { syncWorkspaceChannels } from "@/lib/zernio-sync";
import { getPublicAppUrl } from "@/lib/public-url";
import { getApiWorkspace } from "@/lib/api-workspace";

export const dynamic = "force-dynamic";

// API routes must always return JSON (including auth failures), otherwise the
// client's response.json() call fails with "Unexpected end of JSON input".

// Serialize add+sync per workspace so two concurrent "add key" requests cannot
// interleave duplicate inserts with a sync that sees a half-saved key set.
const addLocks = new Map<string, Promise<unknown>>();
async function withAddLock<T>(workspaceId: string, fn: () => Promise<T>): Promise<T> {
  const prev = addLocks.get(workspaceId) ?? Promise.resolve();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  addLocks.set(workspaceId, prev.then(() => gate));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (addLocks.get(workspaceId) === gate) addLocks.delete(workspaceId);
  }
}

export async function GET() {
  try {
    const workspace = await getApiWorkspace();
    if (!workspace) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const keys = await listWorkspaceZernioKeys(workspace.id);
    return NextResponse.json({ keys });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to list keys" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const workspaceForLock = await getApiWorkspace();
  if (!workspaceForLock) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return withAddLock(workspaceForLock.id, () => handlePost(request, workspaceForLock.id));
}

async function handlePost(request: NextRequest, lockedWorkspaceId: string) {
  try {
    const workspace = { id: lockedWorkspaceId };
    const rawBody = await request.text();
    let body: any = {};
    try { body = JSON.parse(rawBody || "{}"); } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }
    const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
    const label = typeof body.label === "string" ? body.label.trim() : "";
    if (!apiKey) return NextResponse.json({ error: "apiKey is required" }, { status: 400 });

    // Validate before storing anything.
    let accounts: any[] = [];
    try {
      accounts = await testZernioKey(apiKey);
    } catch (err: any) {
      return NextResponse.json({ error: normalizeZernioError(err).message }, { status: 400 });
    }

    const key = await addWorkspaceZernioKey(workspace.id, apiKey, label || null);
    revalidatePath("/dashboard/channels");

    // Sync *every* saved key, not just the one that was added. This is what
    // guarantees all accounts from all keys end up in the channel list.
    // A sync problem must not turn a successful key add into an error response.
    let sync: Awaited<ReturnType<typeof syncWorkspaceChannels>> | null = null;
    let syncError: string | null = null;
    try {
      sync = await syncWorkspaceChannels(workspace.id, {
        appUrl: getPublicAppUrl(),
      });
    } catch (err: any) {
      syncError = normalizeZernioError(err).message;
    }

    return NextResponse.json({
      key,
      accountCount: accounts.length,
      synced: sync?.synced ?? {
        created: 0,
        updated: 0,
        deactivated: 0,
        conversationsImported: 0,
        skipped: [],
        failed: [],
        keyStatuses: [],
        keyErrors: [],
      },
      channels: sync?.channels ?? [],
      syncError,
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to add key" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const workspace = await getApiWorkspace();
    if (!workspace) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
    await deleteWorkspaceZernioKey(workspace.id, id);
    revalidatePath("/dashboard/channels");

    // If no keys remain, deactivate stale channels so the Connections page
    // does not keep showing accounts that can no longer be synced or used.
    const remaining = await listWorkspaceZernioKeys(workspace.id);
    let deactivated = 0;
    if (remaining.length === 0) {
      const supabase = await createServiceClient();
      const { data } = await (supabase as any)
        .from("channels")
        .update({ is_active: false, zernio_key_id: null })
        .eq("workspace_id", workspace.id)
        .eq("is_active", true)
        .select("id");
      deactivated = (data || []).length;
    }

    return NextResponse.json({ ok: true, remainingKeys: remaining.length, deactivated });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to delete key" }, { status: 500 });
  }
}
