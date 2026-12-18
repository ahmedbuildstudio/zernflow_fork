import { NextRequest, NextResponse } from "next/server";
import { getApiWorkspace } from "@/lib/api-workspace";
import { getDecryptedZernioKeys, markZernioKeyStatus, testZernioKey } from "@/lib/zernio-keys";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const workspace = await getApiWorkspace();
    if (!workspace) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const body = await request.json().catch(() => ({}));
    const keyId = typeof body.keyId === "string" ? body.keyId : "";
    if (!keyId) return NextResponse.json({ error: "keyId is required" }, { status: 400 });

    const keys = await getDecryptedZernioKeys(workspace.id);
    const key = keys.find((k) => k.id === keyId);
    if (!key) return NextResponse.json({ error: "Key not found" }, { status: 404 });

    try {
      const accounts = await testZernioKey(key.apiKey);
      await markZernioKeyStatus(workspace.id, keyId, "active", null);
      return NextResponse.json({ ok: true, accountCount: accounts.length });
    } catch (err: any) {
      const msg = err?.message || "Key test failed";
      const lower = msg.toLowerCase();
      const status = lower.includes("rate") ? "rate_limited" : lower.includes("timeout") || lower.includes("network") || lower.includes("fetch") ? "error" : "invalid";
      await markZernioKeyStatus(workspace.id, keyId, status === "error" ? "invalid" : status, msg.slice(0, 500));
      return NextResponse.json({ error: msg, status }, { status: 400 });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to test key" }, { status: 500 });
  }
}
