"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Settings, Key, Hash, Save, Plus, X, Check, Eye, EyeOff, Plug, Loader2, ExternalLink, Users, ChevronRight, Sparkles, Trash2, RefreshCw } from "lucide-react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface WorkspaceSettings {
  id: string;
  name: string;
  globalKeywords: string[];
}

type ZKey = { id: string; label: string | null; masked: string | null; last4: string | null; status: string; lastError: string | null; lastTestedAt: string | null; createdAt: string; };
type SyncIssue = {
  platform: string;
  platformName: string;
  accountName: string | null;
  keyLabel: string | null;
  message: string;
};

function formatSyncIssue(issue: SyncIssue): string {
  const who = [issue.platformName, issue.accountName].filter(Boolean).join(" / ");
  const key = issue.keyLabel ? ` [${issue.keyLabel}]` : "";
  return `${who || issue.platform}${key}: ${issue.message}`;
}


async function readJson(res: Response) {
  const text = await res.text();
  if (!text) return {} as any;
  try { return JSON.parse(text); } catch {
    return { error: text.slice(0, 200) || 'Request failed (' + res.status + ')' };
  }
}
export function SettingsView({ workspace }: { workspace: WorkspaceSettings }) {
  const router = useRouter();
  const [name, setName] = useState(workspace.name);
  const [keywords, setKeywords] = useState<string[]>(workspace.globalKeywords);
  const [newKeyword, setNewKeyword] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // AI provider state
  const [aiBaseUrl, setAiBaseUrl] = useState("");
  const [aiApiKey, setAiApiKey] = useState("");
  const [aiHasKey, setAiHasKey] = useState(false);
  const [aiMasked, setAiMasked] = useState<string | null>(null);
  const [aiDefaultModel, setAiDefaultModel] = useState("auto");
  const [aiModels, setAiModels] = useState<string[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSaving, setAiSaving] = useState(false);
  const [aiMsg, setAiMsg] = useState<string | null>(null);
  const [aiErr, setAiErr] = useState<string | null>(null);
  const [showAiKey, setShowAiKey] = useState(false);

  // Zernio keys
  const [zKeys, setZKeys] = useState<ZKey[]>([]);
  const [zNewKey, setZNewKey] = useState("");
  const [zNewLabel, setZNewLabel] = useState("");
  const [zLoading, setZLoading] = useState(false);
  const [zAdding, setZAdding] = useState(false);
  const [zMsg, setZMsg] = useState<string | null>(null);
  const [zErr, setZErr] = useState<string | null>(null);
  const [showZKey, setShowZKey] = useState(false);
  const [zKeyStatuses, setZKeyStatuses] = useState<Array<{ keyId: string; label: string | null; status: string; accountCount: number; error: string | null }>>([]);
  const [zSyncIssues, setZSyncIssues] = useState<{ skipped: SyncIssue[]; failed: SyncIssue[] }>({ skipped: [], failed: [] });
  const [zSyncing, setZSyncing] = useState(false);
  const [zKeyBusy, setZKeyBusy] = useState<string | null>(null);

  async function loadAi() {
    setAiLoading(true); setAiErr(null);
    try {
      const res = await fetch("/api/v1/settings/ai-provider");
      const d = await readJson(res);
      if (!res.ok) throw new Error(d?.error || "Failed to load AI settings");
      setAiBaseUrl(d.baseUrl || ""); setAiHasKey(!!d.hasKey); setAiMasked(d.apiKeyMasked || null); setAiDefaultModel(d.defaultModel || "auto");
    } catch (e: any) { setAiErr(e?.message || "Failed to load AI settings"); }
    finally { setAiLoading(false); }
  }
  async function loadZKeys() {
    setZLoading(true); setZErr(null);
    try {
      const res = await fetch("/api/v1/settings/zernio-keys", { cache: "no-store" });
      const d = await readJson(res);
      if (!res.ok) throw new Error(d?.error || "Failed to load Zernio keys");
      setZKeys(d.keys || []);
    } catch (e: any) { setZErr(e?.message || "Failed to load Zernio keys"); }
    finally { setZLoading(false); }
  }
  useEffect(() => { loadAi(); loadZKeys(); }, []);

  function addKeyword() {
    const trimmed = newKeyword.trim().toLowerCase();
    if (!trimmed || keywords.includes(trimmed)) { setNewKeyword(""); return; }
    setKeywords((p) => [...p, trimmed]); setNewKeyword("");
  }
  function removeKeyword(kw: string) { setKeywords((p) => p.filter((k) => k !== kw)); }

  async function handleSave() {
    if (saving) return;
    setSaving(true); setError(null); setSaved(false);
    try {
      const supabase = createClient();
      const { error: updateError } = await supabase.from("workspaces").update({ name: name.trim(), global_keywords: keywords }).eq("id", workspace.id).select("id").single();
      if (updateError) throw new Error(updateError.message);
      setSaved(true); setTimeout(() => setSaved(false), 3000);
    } catch (err: any) { setError(err?.message || "Failed to save settings."); }
    finally { setSaving(false); }
  }

  async function saveAiProvider(clearKey = false) {
    setAiSaving(true); setAiErr(null); setAiMsg(null);
    try {
      const payload: any = { baseUrl: aiBaseUrl.trim(), defaultModel: aiDefaultModel || "auto" };
      if (clearKey) payload.apiKey = "";
      else if (aiApiKey.trim()) payload.apiKey = aiApiKey.trim();
      const res = await fetch("/api/v1/settings/ai-provider", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const d = await readJson(res);
      if (!res.ok) throw new Error(d?.error || "Failed to save AI provider");
      setAiHasKey(!!d.hasKey); setAiMasked(d.apiKeyMasked || null); setAiApiKey(""); setAiMsg(clearKey ? "API key cleared." : "AI provider saved.");
      if (d.defaultModel) setAiDefaultModel(d.defaultModel);
    } catch (e: any) { setAiErr(e?.message || "Failed to save AI provider"); }
    finally { setAiSaving(false); }
  }

  async function fetchModels() {
    setAiLoading(true); setAiErr(null); setAiMsg(null);
    try {
      const res = await fetch("/api/v1/settings/ai-provider/models", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ baseUrl: aiBaseUrl.trim(), apiKey: aiApiKey.trim() || undefined }) });
      const d = await readJson(res);
      if (!res.ok) throw new Error(d?.error || "Failed to fetch models");
      setAiModels(Array.isArray(d.models) ? d.models : []);
      setAiMsg(`Loaded ${(d.models || []).length} models.`);
      if ((!aiDefaultModel || aiDefaultModel === "auto") && Array.isArray(d.models) && d.models.length > 0) {
        // keep auto as default selection; don't force change
      }
    } catch (e: any) { setAiErr(e?.message || "Failed to fetch models"); }
    finally { setAiLoading(false); }
  }

  async function addZernioKey() {
    const key = zNewKey.trim(); if (!key) return;
    setZAdding(true); setZErr(null); setZMsg(null);
    try {
      const res = await fetch("/api/v1/settings/zernio-keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ apiKey: key, label: zNewLabel.trim() || undefined }) });
      const d = await readJson(res);
      if (!res.ok) throw new Error(d?.error || "Failed to add key");
      setZNewKey(""); setZNewLabel("");
      const s = d.synced || {};
      const summary = [s.created ? `${s.created} channels added` : null, s.updated ? `${s.updated} updated` : null].filter(Boolean).join(", ");
      setZMsg(`Key added${d.accountCount != null ? ` (${d.accountCount} accounts found)` : ""}. ${summary || "All channels up to date."} Synced all saved keys.`);
      setZKeyStatuses(Array.isArray(s.keyStatuses) ? s.keyStatuses : []);
      setZSyncIssues({ skipped: Array.isArray(s.skipped) ? s.skipped : [], failed: Array.isArray(s.failed) ? s.failed : [] });
      if (d.syncError) setZErr(`Key added, but sync failed: ${d.syncError}`);
      const keyErrs = Array.isArray(s.keyErrors) ? s.keyErrors : [];
      if (keyErrs.length > 0) {
        setZErr((prev) => [prev, ...keyErrs.map((k: any) => `${k.label || "Zernio key"}: ${k.error}`)].filter(Boolean).join(" | "));
      }
      await loadZKeys();
      router.refresh();
    } catch (e: any) { setZErr(e?.message || "Failed to add key"); }
    finally { setZAdding(false); }
  }

  async function removeZernioKey(id: string) {
    setZKeyBusy(id); setZErr(null); setZMsg(null);
    try {
      const res = await fetch(`/api/v1/settings/zernio-keys?id=${encodeURIComponent(id)}`, { method: "DELETE", cache: "no-store" });
      const d = await readJson(res);
      if (!res.ok) throw new Error(d?.error || "Failed to remove key");
      setZKeys((p) => p.filter((k) => k.id !== id));
      if (typeof d?.remainingKeys === "number" && d.remainingKeys === 0) {
        setZKeyStatuses([]);
        setZSyncIssues({ skipped: [], failed: [] });
        setZMsg(d.deactivated ? "Key removed. No keys left, so connected channels were deactivated." : "Key removed. No keys left.");
      } else {
        setZMsg("Key removed.");
      }
      router.refresh();
    } catch (e: any) { setZErr(e?.message || "Failed to remove key"); }
    finally { setZKeyBusy(null); }
  }

  async function testZernioKey(id: string) {
    setZKeyBusy(id); setZErr(null); setZMsg(null);
    try {
      const res = await fetch("/api/v1/settings/zernio-keys/test", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ keyId: id }) });
      const d = await readJson(res);
      if (!res.ok) throw new Error(d?.error || "Key test failed");
      setZMsg(`Key is valid (${d.accountCount ?? 0} accounts).`);
      await loadZKeys();
    } catch (e: any) { setZErr(e?.message || "Key test failed"); await loadZKeys(); }
    finally { setZKeyBusy(null); }
  }

  async function syncAllZernioKeys() {
    setZSyncing(true); setZErr(null); setZMsg(null);
    try {
      const res = await fetch("/api/v1/channels/sync", { method: "POST", cache: "no-store" });
      const d = await readJson(res);
      if (!res.ok) throw new Error(d?.error || "Sync failed");
      const s = d.synced || {};
      setZKeyStatuses(Array.isArray(s.keyStatuses) ? s.keyStatuses : []);
      const skipped: SyncIssue[] = Array.isArray(s.skipped) ? s.skipped : [];
      const failed: SyncIssue[] = Array.isArray(s.failed) ? s.failed : [];
      setZSyncIssues({ skipped, failed });
      const errors = Array.isArray(s.keyErrors) ? s.keyErrors : [];
      const summary = [s.created ? `${s.created} added` : null, s.updated ? `${s.updated} updated` : null, skipped.length ? `${skipped.length} skipped` : null, failed.length ? `${failed.length} failed` : null].filter(Boolean).join(", ") || "All channels up to date";
      const keyErrText = errors.map((k: any) => `${k.label || "Zernio key"}: ${k.error}`).join("; ");
      setZMsg(d.message ? `${d.message} ${summary}.` : `${summary}. ${keyErrText ? `Key issues: ${keyErrText}. Other keys still synced.` : "All keys synced."}`);
    } catch (e: any) { setZErr(e?.message || "Sync failed"); }
    finally { setZSyncing(false); await loadZKeys(); }
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border px-8 py-6">
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your workspace settings</p>
      </div>

      <div className="flex-1 overflow-auto">
        <div className="mx-auto max-w-2xl space-y-8 px-8 py-8">
          <section>
            <div className="flex items-center gap-2"><Settings className="h-4 w-4 text-muted-foreground" /><h2 className="text-sm font-semibold">General</h2></div>
            <div className="mt-4">
              <label className="text-xs font-medium text-muted-foreground">Workspace Name</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
            </div>
          </section>

          <hr className="border-border" />

          <section>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2"><Key className="h-4 w-4 text-muted-foreground" /><h2 className="text-sm font-semibold">Zernio API Keys</h2></div>
              <button onClick={syncAllZernioKeys} disabled={zSyncing || zAdding || zKeys.length === 0} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1 text-xs font-medium hover:bg-muted disabled:opacity-50">
                {zSyncing ? <Loader2 className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />} Sync all keys
              </button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">Add one or more Zernio API keys. Channels from all keys are synced; each channel remembers which key it belongs to. If one key fails, others keep working.</p>
            <div className="mt-4 space-y-3">
              <div className="flex gap-2">
                <input type="text" value={zNewLabel} onChange={(e)=>setZNewLabel(e.target.value)} placeholder="Label (optional)" className="w-40 rounded-lg border border-input bg-background px-3 py-2 text-sm" />
                <div className="relative flex-1">
                  <input type={showZKey ? "text" : "password"} value={zNewKey} onChange={(e)=>setZNewKey(e.target.value)} placeholder="Paste Zernio API key" className="w-full rounded-lg border border-input bg-background px-3 py-2 pr-10 text-sm font-mono placeholder:font-sans" />
                  <button type="button" onClick={()=>setShowZKey(!showZKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">{showZKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                </div>
                <button onClick={addZernioKey} disabled={!zNewKey.trim() || zAdding || zSyncing} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">
                  {zAdding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Add
                </button>
              </div>
              {zErr && <p className="text-xs text-red-600">{zErr}</p>}
              {zMsg && <p className="text-xs text-green-600">{zMsg}</p>}
              {zKeyStatuses.length > 0 && (
                <div className="space-y-1 rounded-lg border border-border bg-muted/30 p-2">
                  {zKeyStatuses.map((s) => (
                    <p key={s.keyId} className="text-[11px] text-muted-foreground">
                      <span className="font-medium text-foreground">{s.label || "Zernio key"}</span>: {s.status} - {s.accountCount} accounts
                      {s.error ? <span className="text-red-600"> - {s.error}</span> : null}
                    </p>
                  ))}
                  {zSyncIssues.skipped.map((issue, i) => (
                    <p key={`skipped-${i}`} className="text-[11px] text-amber-700">
                      Skipped - {formatSyncIssue(issue)}
                    </p>
                  ))}
                  {zSyncIssues.failed.map((issue, i) => (
                    <p key={`failed-${i}`} className="text-[11px] text-red-600">
                      Failed - {formatSyncIssue(issue)}
                    </p>
                  ))}
                </div>
              )}
              <div className="space-y-2">
                {zLoading ? <p className="text-xs text-muted-foreground">Loading keys...</p> : zKeys.length === 0 ? <p className="text-xs text-muted-foreground/70">No Zernio keys configured yet.</p> : zKeys.map((k) => (
                  <div key={k.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{k.label || "Untitled key"}</span>
                        <span className="font-mono text-xs text-muted-foreground">{k.masked || (k.last4 ? `****${k.last4}` : "")}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] ${k.status === "active" ? "bg-green-100 text-green-700" : k.status === "rate_limited" ? "bg-amber-100 text-amber-700" : "bg-red-100 text-red-700"}`}>{k.status === "needs_readding" ? "needs re-adding" : k.status}</span>
                        {k.status === "needs_readding" && <p className="mt-1 text-xs text-red-600">This key cannot be decrypted with the current encryption secret. Re-add it; it has not been deleted.</p>}
                      </div>
                      {k.lastError && <p className="mt-0.5 truncate text-[11px] text-red-600">{k.lastError}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => testZernioKey(k.id)} disabled={zAdding || zSyncing || zKeyBusy === k.id} className="rounded-md border border-border px-2 py-1 text-xs hover:bg-muted disabled:opacity-50">{zKeyBusy === k.id ? "Testing..." : "Test"}</button>
                      <button onClick={() => removeZernioKey(k.id)} disabled={zAdding || zSyncing || zKeyBusy === k.id} className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-muted hover:text-red-600 disabled:opacity-50" title="Remove key"><Trash2 className="h-3.5 w-3.5" /></button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          <hr className="border-border" />

          <section>
            <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-muted-foreground" /><h2 className="text-sm font-semibold">AI Provider (OpenAI-compatible)</h2></div>
            <p className="mt-1 text-xs text-muted-foreground">Configure a custom OpenAI-compatible provider for AI Response nodes. Leave unconfigured to use the existing Vercel AI Gateway / env key behavior.</p>
            <div className="mt-4 space-y-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Base URL</label>
                <input type="text" value={aiBaseUrl} onChange={(e)=>setAiBaseUrl(e.target.value)} placeholder="https://api.example.com/v1" className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm font-mono placeholder:font-sans" />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">API Key {aiHasKey && aiMasked ? <span className="ml-2 font-normal text-green-600">Configured ({aiMasked})</span> : null}</label>
                <div className="relative mt-1.5">
                  <input type={showAiKey ? "text" : "password"} value={aiApiKey} onChange={(e)=>setAiApiKey(e.target.value)} placeholder={aiHasKey ? "Enter a new key to replace" : "Enter provider API key"} className="w-full rounded-lg border border-input bg-background px-3 py-2 pr-10 text-sm font-mono placeholder:font-sans" />
                  <button type="button" onClick={()=>setShowAiKey(!showAiKey)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">{showAiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                </div>
                <div className="mt-2 flex gap-2">
                  <button onClick={()=>saveAiProvider(false)} disabled={aiSaving} className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-50">{aiSaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />} Save Provider</button>
                  <button onClick={()=>saveAiProvider(true)} disabled={aiSaving || !aiHasKey} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50">Clear Key</button>
                  <button onClick={fetchModels} disabled={aiLoading || (!aiBaseUrl.trim() && !aiHasKey)} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium hover:bg-muted disabled:opacity-50">{aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />} Fetch Models</button>
                </div>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Default Model</label>
                <select value={aiDefaultModel} onChange={(e)=>setAiDefaultModel(e.target.value)} className="mt-1.5 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm">
                  <option value="auto">auto</option>
                  {aiModels.map((m) => <option key={m} value={m}>{m}</option>)}
                  {aiDefaultModel && aiDefaultModel !== "auto" && !aiModels.includes(aiDefaultModel) && <option value={aiDefaultModel}>{aiDefaultModel}</option>}
                </select>
                <p className="mt-1 text-[11px] text-muted-foreground/60">Default used when an AI Response node selects “Use default”.</p>
              </div>
              {aiErr && <p className="text-xs text-red-600">{aiErr}</p>}
              {aiMsg && <p className="text-xs text-green-600">{aiMsg}</p>}
            </div>
          </section>

          <hr className="border-border" />

          <section>
            <div className="flex items-center gap-2"><Hash className="h-4 w-4 text-muted-foreground" /><h2 className="text-sm font-semibold">Global Keywords</h2></div>
            <p className="mt-1 text-xs text-muted-foreground">Keywords that trigger flows across all channels. Flow-specific triggers take priority over global keywords.</p>
            <div className="mt-4 flex gap-2">
              <input type="text" value={newKeyword} onChange={(e) => setNewKeyword(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKeyword(); } }} placeholder="Add a keyword..." className="flex-1 rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring" />
              <button onClick={addKeyword} disabled={!newKeyword.trim()} className="rounded-lg bg-secondary px-3 py-2 text-sm font-medium text-secondary-foreground hover:opacity-90 disabled:opacity-50"><Plus className="h-4 w-4" /></button>
            </div>
            {keywords.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">{keywords.map((kw) => (
                <span key={kw} className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs font-medium">{kw}<button onClick={() => removeKeyword(kw)} className="ml-0.5 rounded-full p-0.5 text-muted-foreground hover:bg-background hover:text-foreground"><X className="h-3 w-3" /></button></span>
              ))}</div>
            ) : <p className="mt-3 text-xs text-muted-foreground/70">No global keywords configured</p>}
          </section>

          <hr className="border-border" />

          <section>
            <div className="flex items-center gap-2"><Users className="h-4 w-4 text-muted-foreground" /><h2 className="text-sm font-semibold">Team</h2></div>
            <p className="mt-1 text-xs text-muted-foreground">Manage workspace members and invitations.</p>
            <Link href="/dashboard/settings/team" className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-sm font-medium text-foreground hover:bg-muted"><Users className="h-4 w-4" />Manage Team<ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /></Link>
          </section>

          <hr className="border-border" />

          <div className="flex items-center gap-3">
            <button onClick={handleSave} disabled={saving || !name.trim()} className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2 text-sm font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50">
              {saving ? <><div className="h-4 w-4 animate-spin rounded-full border-2 border-primary-foreground border-t-transparent" />Saving...</> : <><Save className="h-4 w-4" />Save Changes</>}
            </button>
            {saved && <span className="flex items-center gap-1 text-sm text-green-600"><Check className="h-4 w-4" />Settings saved</span>}
            {error && <span className="text-sm text-red-600">{error}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}

