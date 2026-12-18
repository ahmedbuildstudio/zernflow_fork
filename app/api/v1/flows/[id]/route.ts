import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

async function ownedFlow(id: string) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  const { data: membership } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", user.id).limit(1).single();
  if (!membership) return { supabase, response: NextResponse.json({ error: "No workspace" }, { status: 404 }) };
  const { data: flow, error } = await supabase.from("flows").select("*").eq("id", id).eq("workspace_id", membership.workspace_id).maybeSingle();
  if (error) return { supabase, response: NextResponse.json({ error: error.message }, { status: 500 }) };
  if (!flow) return { supabase, response: NextResponse.json({ error: "Flow not found" }, { status: 404 }) };
  return { supabase, flow };
}

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try { const result = await ownedFlow((await params).id); return result.response || NextResponse.json(result.flow); }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to load flow" }, { status: 500 }); }
}

export async function DELETE(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const result = await ownedFlow((await params).id);
    if (result.response) return result.response;
    const { error } = await result.supabase.from("flows").delete().eq("id", (await params).id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to delete flow" }, { status: 500 }); }
}
