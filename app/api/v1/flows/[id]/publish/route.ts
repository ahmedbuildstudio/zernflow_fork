import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const id = (await params).id;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { data: membership } = await supabase.from("workspace_members").select("workspace_id").eq("user_id", user.id).limit(1).single();
    if (!membership) return NextResponse.json({ error: "No workspace" }, { status: 404 });
    const { data: flow } = await supabase.from("flows").select("*").eq("id", id).eq("workspace_id", membership.workspace_id).maybeSingle();
    if (!flow) return NextResponse.json({ error: "Flow not found" }, { status: 404 });
    const { data, error } = await supabase.from("flows").update({ status: "published", published_at: new Date().toISOString(), version: (flow.version || 1) + 1 }).eq("id", id).select().single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json(data);
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to publish flow" }, { status: 500 }); }
}
