"use client";

import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/types/database";

type Tag = Database["public"]["Tables"]["tags"]["Row"];

export function ContactTagsEditor({ contactId, workspaceId }: { contactId: string; workspaceId: string }) {
  const [tags, setTags] = useState<Tag[]>([]);
  const [assigned, setAssigned] = useState<Set<string>>(new Set());
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6366f1");
  const [busy, setBusy] = useState(false);
  const supabase = createClient();

  async function load() {
    const [{ data: all }, { data: links }] = await Promise.all([
      supabase.from("tags").select("*").eq("workspace_id", workspaceId).order("name"),
      supabase.from("contact_tags").select("tag_id").eq("contact_id", contactId),
    ]);
    setTags(all || []);
    setAssigned(new Set((links || []).map((link) => link.tag_id)));
  }
  useEffect(() => { void load(); }, [contactId, workspaceId]);

  async function toggle(tag: Tag) {
    setBusy(true);
    if (assigned.has(tag.id)) await supabase.from("contact_tags").delete().eq("contact_id", contactId).eq("tag_id", tag.id);
    else await supabase.from("contact_tags").insert({ contact_id: contactId, tag_id: tag.id });
    await load(); setBusy(false);
  }

  async function createTag() {
    const trimmed = name.trim(); if (!trimmed) return;
    setBusy(true);
    const { data } = await supabase.from("tags").upsert({ workspace_id: workspaceId, name: trimmed, color }, { onConflict: "workspace_id,name" }).select().single();
    if (data) await supabase.from("contact_tags").upsert({ contact_id: contactId, tag_id: data.id });
    setName(""); await load(); setBusy(false);
  }

  return <div className="mt-6 rounded-xl border border-border p-4">
    <h2 className="font-medium">Tags</h2>
    <div className="mt-3 flex flex-wrap gap-2">
      {tags.map((tag) => <button key={tag.id} disabled={busy} onClick={() => toggle(tag)} className="rounded-full border px-2.5 py-1 text-xs" style={{ color: tag.color || undefined, backgroundColor: assigned.has(tag.id) ? `${tag.color || "#6366f1"}20` : undefined }}>{assigned.has(tag.id) ? "✓ " : ""}{tag.name}</button>)}
      {tags.length === 0 && <span className="text-xs text-muted-foreground">No tags yet.</span>}
    </div>
    <div className="mt-4 flex items-center gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New tag name" className="rounded-md border px-2 py-1.5 text-sm" />
      <input type="color" value={color} onChange={(e) => setColor(e.target.value)} aria-label="Tag colour" className="h-8 w-8" />
      <button onClick={createTag} disabled={busy || !name.trim()} className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-sm disabled:opacity-50"><Plus className="h-3.5 w-3.5" />Create</button>
    </div>
    <p className="mt-2 text-xs text-muted-foreground">Click a tag to add or remove it.</p>
  </div>;
}
