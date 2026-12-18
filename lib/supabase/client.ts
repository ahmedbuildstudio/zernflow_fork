import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/types/database";
import { getSupabaseBrowserEnv, getSupabaseEnv } from "@/lib/supabase/env";

const { configured } = getSupabaseEnv();
export const supabaseConfigured = configured;

export function createClient() {
  const { url, anonKey } = getSupabaseBrowserEnv();
  return createBrowserClient<Database>(url, anonKey);
}
