export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return {
    url,
    anonKey,
    configured: !!(url && anonKey),
  };
}

export function getSupabaseBrowserEnv() {
  const { url, anonKey, configured } = getSupabaseEnv();
  if (configured) return { url: url as string, anonKey: anonKey as string };
  if (process.env.NODE_ENV !== "production") {
    return { url: "http://localhost:54321", anonKey: "missing-anon-key" };
  }
  throw new Error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. Set Supabase environment variables before running in production."
  );
}

export function getSupabaseServiceEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return { url, serviceKey, configured: !!(url && serviceKey) };
}
