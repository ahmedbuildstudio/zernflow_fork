export function getPublicAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw) return normalizeUrl(raw);
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  throw new Error(
    "Missing NEXT_PUBLIC_APP_URL. Set it to your public app base URL (for example https://app.example.com)."
  );
}

export function getPublicSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (raw) return normalizeUrl(raw);
  if (process.env.NODE_ENV !== "production") return "http://localhost:3000";
  // Allow production builds to complete in environments where public URL is injected at runtime.
  if (process.env.NEXT_PHASE === "phase-production-build") return "http://localhost:3000";
  throw new Error(
    "Missing NEXT_PUBLIC_SITE_URL (or NEXT_PUBLIC_APP_URL). Set it to your public site URL (for example https://example.com)."
  );
}

function normalizeUrl(value: string): string {
  const url = new URL(value);
  return url.toString().replace(/\/+$/, "");
}
