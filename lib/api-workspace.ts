import { createClient } from "@/lib/supabase/server";

/**
 * Workspace lookup for API routes. Unlike getWorkspace() from lib/workspace,
 * this never calls redirect() (which would produce an HTML response instead
 * of JSON on auth failure).
 */
export async function getApiWorkspace() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: membership } = await (supabase as any)
    .from("workspace_members")
    .select("workspace_id, workspaces(*)")
    .eq("user_id", user.id)
    .limit(1)
    .single();

  if (!membership?.workspaces) return null;
  return membership.workspaces as { id: string };
}
