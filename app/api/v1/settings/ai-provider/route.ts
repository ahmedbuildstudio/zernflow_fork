import { NextRequest, NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { fetchProviderModels, getDecryptedAiProvider, getWorkspaceAiProvider, normalizeBaseUrl } from "@/lib/ai-provider";

export async function GET() {
  try {
    const { workspace } = await getWorkspace();
    const config = await getWorkspaceAiProvider(workspace.id);
    return NextResponse.json({
      baseUrl: config.baseUrl || "",
      hasKey: config.hasKey,
      apiKeyMasked: config.apiKeyMasked,
      defaultModel: config.defaultModel || "auto",
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to load AI provider settings" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const { workspace } = await getWorkspace();
    const body = await request.json();
    const baseUrl = typeof body.baseUrl === "string" ? body.baseUrl : undefined;
    const apiKey = typeof body.apiKey === "string" ? body.apiKey : undefined; // "" clears, undefined no change
    const defaultModel = typeof body.defaultModel === "string" ? body.defaultModel : undefined;

    // validate
    if (baseUrl !== undefined && baseUrl.trim()) {
      try { new URL(normalizeBaseUrl(baseUrl)); } catch { return NextResponse.json({ error: "Invalid base URL" }, { status: 400 }); }
    }

    const { upsertWorkspaceAiProvider } = await import("@/lib/ai-provider");
    await upsertWorkspaceAiProvider(workspace.id, {
      baseUrl,
      apiKey,
      defaultModel,
    });

    const config = await getWorkspaceAiProvider(workspace.id);
    return NextResponse.json({
      ok: true,
      baseUrl: config.baseUrl || "",
      hasKey: config.hasKey,
      apiKeyMasked: config.apiKeyMasked,
      defaultModel: config.defaultModel || "auto",
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to save AI provider settings" }, { status: 500 });
  }
}
