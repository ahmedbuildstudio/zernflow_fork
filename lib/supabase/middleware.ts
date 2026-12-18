import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicAppUrl } from "@/lib/public-url";

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const pathname = request.nextUrl.pathname;
  const isApiRoute = pathname.startsWith("/api/");
  // Behind a reverse proxy the browser-facing origin must be the public URL,
  // not the internal host Next.js sees. Prefer the forwarded headers, then env.
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim();
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  let appUrl: string | null = null;
  try { appUrl = getPublicAppUrl(); } catch { appUrl = null; }
  const publicOrigin = forwardedProto && forwardedHost
    ? `${forwardedProto}://${forwardedHost}`
    : appUrl || request.nextUrl.origin;

  if (!url || !anonKey) {
    // Missing local setup: show setup page instead of crashing Supabase client creation.
    if (!isApiRoute && pathname !== "/setup" && !pathname.startsWith("/_next") && pathname !== "/favicon.ico") {
      const to = request.nextUrl.clone();
      to.pathname = "/setup";
      return NextResponse.redirect(to);
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, {
              ...options,
              // Secure cookies on HTTPS deployments (including through proxies).
              secure: publicOrigin.startsWith("https://") ? true : options?.secure,
              sameSite: options?.sameSite ?? "lax",
              path: options?.path ?? "/",
            })
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isAuthPage = pathname === "/login" || pathname === "/register";
  const isAuthCallback = pathname === "/auth/callback";
  const isDashboard = pathname.startsWith("/dashboard");

  // Auth callback and API routes (including webhooks) always pass through
  if (isAuthCallback || isApiRoute) {
    return supabaseResponse;
  }

  // Redirect logged-in users away from auth pages to dashboard
  if (user && isAuthPage) {
    const u = new URL("/dashboard", publicOrigin);
    const redirectResponse = NextResponse.redirect(u);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value, {
        path: cookie.path || "/",
        secure: cookie.secure || publicOrigin.startsWith("https://"),
        sameSite: cookie.sameSite || "lax",
        httpOnly: cookie.httpOnly,
        expires: cookie.expires,
        maxAge: cookie.maxAge,
        domain: cookie.domain,
      });
    });
    return redirectResponse;
  }

  // Redirect unauthenticated users trying to access dashboard to login
  if (!user && isDashboard) {
    const u = new URL("/login", publicOrigin);
    const redirectResponse = NextResponse.redirect(u);
    supabaseResponse.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie.name, cookie.value, {
        path: cookie.path || "/",
        secure: cookie.secure || publicOrigin.startsWith("https://"),
        sameSite: cookie.sameSite || "lax",
        httpOnly: cookie.httpOnly,
        expires: cookie.expires,
        maxAge: cookie.maxAge,
        domain: cookie.domain,
      });
    });
    return redirectResponse;
  }

  return supabaseResponse;
}
