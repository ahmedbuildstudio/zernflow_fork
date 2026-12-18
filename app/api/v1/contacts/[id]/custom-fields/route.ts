import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { data: { user } } = await (await createClient()).auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { id } = await params;
    const client = await createServiceClient();
    const { data: membership } = await client.from("workspace_members").select("workspace_id").eq("user_id", user.id).limit(1).single();
    if (!membership) return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    const { data: contact } = await client.from("contacts").select("id").eq("id", id).eq("workspace_id", membership.workspace_id).single();
    if (!contact) return NextResponse.json({ error: "Contact not found" }, { status: 404 });
    const { data, error } = await client.from("contact_custom_fields").select("field_id, value").eq("contact_id", id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ fields: data || [] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to load custom fields" }, { status: 500 });
  }
}
