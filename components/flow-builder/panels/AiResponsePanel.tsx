"use client";

import { useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";

const POPULAR_MODELS = [
  { id: "openai/gpt-4o-mini", label: "GPT-4o Mini" },
  { id: "openai/gpt-4o", label: "GPT-4o" },
  { id: "anthropic/claude-sonnet-4-5-20250929", label: "Claude Sonnet 4.5" },
  { id: "google/gemini-2.0-flash", label: "Gemini 2.0 Flash" },
];

interface AiResponsePanelData {
  systemPrompt?: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  contextMessages?: number;
  sendDirectly?: boolean;
  [key: string]: unknown;
}

interface AiResponsePanelProps {
  data: Record<string, unknown>;
  onChange: (data: Record<string, unknown>) => void;
}

export function AiResponsePanel({ data: rawData, onChange }: AiResponsePanelProps) {
  const data = rawData as AiResponsePanelData;
  const currentModel = data.model || "__default__";
  const [models, setModels] = useState<string[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [modelsError, setModelsError] = useState<string | null>(null);
  const [defaultModel, setDefaultModel] = useState<string>("auto");

  async function loadModels() {
    setLoadingModels(true);
    setModelsError(null);
    try {
      const cfgRes = await fetch("/api/v1/settings/ai-provider");
      const cfg = await cfgRes.json().catch(() => ({}));
      if (cfg?.defaultModel) setDefaultModel(cfg.defaultModel || "auto");
      if (cfg?.hasKey && cfg?.baseUrl) {
        const res = await fetch("/api/v1/settings/ai-provider/models", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body?.error || "Failed to fetch models");
        setModels(Array.isArray(body?.models) ? body.models : []);
      } else {
        setModels([]);
      }
    } catch (e: any) {
      setModelsError(e?.message || "Failed to load models");
      setModels([]);
    } finally {
      setLoadingModels(false);
    }
  }

  useEffect(() => { loadModels(); }, []);

  return (
    <div className="space-y-4">
      <div>
        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">System Prompt</label>
        <textarea
          value={data.systemPrompt || ""}
          onChange={(e) => onChange({ ...data, systemPrompt: e.target.value })}
          placeholder="You are a helpful customer support agent..."
          rows={8}
          className="w-full resize-none rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        <p className="mt-1 text-[11px] text-muted-foreground/60">Instructions for how the AI should behave and respond.</p>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="block text-xs font-medium text-muted-foreground">Model</label>
          <button type="button" onClick={loadModels} className="inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground">
            {loadingModels ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            Refresh
          </button>
        </div>
        <select
          value={currentModel}
          onChange={(e) => onChange({ ...data, model: e.target.value })}
          className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        >
          <option value="__default__">Use default ({defaultModel || "auto"})</option>
          {models.length > 0 ? (
            <optgroup label="Provider models">
              {models.map((m) => (<option key={m} value={m}>{m}</option>))}
            </optgroup>
          ) : (
            <optgroup label="Popular models (gateway fallback)">
              {POPULAR_MODELS.map((m) => (<option key={m.id} value={m.id}>{m.label} ({m.id})</option>))}
            </optgroup>
          )}
        </select>
        {modelsError && <p className="mt-1.5 text-[11px] text-red-600">{modelsError}</p>}
        <p className="mt-1.5 text-[11px] text-muted-foreground/60">Uses your configured AI provider when set (Settings). Otherwise falls back to the built-in gateway/env key.</p>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between">
          <label className="text-xs font-medium text-muted-foreground">Temperature</label>
          <span className="text-xs text-muted-foreground">{data.temperature ?? 0.7}</span>
        </div>
        <input type="range" min={0} max={1} step={0.1} value={data.temperature ?? 0.7} onChange={(e) => onChange({ ...data, temperature: parseFloat(e.target.value) })} className="w-full" />
        <div className="mt-1 flex justify-between text-[11px] text-muted-foreground/60"><span>Precise</span><span>Creative</span></div>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Max Tokens</label>
        <input type="number" value={data.maxTokens ?? 500} onChange={(e) => onChange({ ...data, maxTokens: parseInt(e.target.value) || 500 })} min={1} max={4096} className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
        <p className="mt-1 text-[11px] text-muted-foreground/60">Maximum length of the AI response.</p>
      </div>

      <div>
        <label className="mb-1.5 block text-xs font-medium text-muted-foreground">Context Messages</label>
        <input type="number" value={data.contextMessages ?? 10} onChange={(e) => onChange({ ...data, contextMessages: parseInt(e.target.value) || 10 })} min={1} max={50} className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/60 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500" />
        <p className="mt-1 text-[11px] text-muted-foreground/60">How many past messages to include as context for the AI.</p>
      </div>

      <div>
        <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <input type="checkbox" checked={data.sendDirectly ?? true} onChange={(e) => onChange({ ...data, sendDirectly: e.target.checked })} className="h-3.5 w-3.5 rounded border-border text-blue-500 focus:ring-blue-500" />
          Send response automatically
        </label>
        <p className="mt-1 text-[11px] text-muted-foreground/60">The generated response is always available to later nodes as {"{{ai_response}}"}. Turn this off to only store it and send it yourself with a Send Message node.</p>
      </div>
    </div>
  );
}
