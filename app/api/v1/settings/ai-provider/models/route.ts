import { NextRequest, NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { fetchProviderModels, getDecryptedAiProvider, normalizeBaseUrl } from "@/lib/ai-provider";

export async function POST(request: NextRequest) {
  try {
    const { workspace } = await getWorkspace();
    const body = await request.json().catch(() => ({}));
    const baseUrlInput = typeof body.baseUrl === "string" ? body.baseUrl : "";
    const apiKeyInput = typeof body.apiKey === "string" ? body.apiKey : "";

    let baseUrl = baseUrlInput.trim();
    let apiKey = apiKeyInput.trim();

    if (!baseUrl || !apiKey) {
      // fall back to saved config
      const saved = await getDecryptedAiProvider(workspace.id);
      if (!baseUrl) baseUrl = saved?.baseUrl || "";
      if (!apiKey) apiKey = saved?.apiKey || "";
    }

    if (!baseUrl) return NextResponse.json({ error: "Base URL is required" }, { status: 400 });
    if (!apiKey) return NextResponse.json({ error: "API key is required" }, { status: 400 });
    try { new URL(normalizeBaseUrl(baseUrl)); } catch { return NextResponse.json({ error: "Invalid base URL" }, { status: 400 }); }

    const models = await fetchProviderModels(baseUrl, apiKey);
    return NextResponse.json({ models });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Failed to fetch models" }, { status: 400 });
  }
}
