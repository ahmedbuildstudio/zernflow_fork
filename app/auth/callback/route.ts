import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getPublicAppUrl } from "@/lib/public-url";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = getPublicAppUrl();
  const code = searchParams.get("code");
  const rawNext = searchParams.get("next") ?? "/dashboard";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/dashboard";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth`);
}
