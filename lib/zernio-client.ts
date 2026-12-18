/**
 * Zernio API client.
 *
 * Thin wrapper around the official @zernio/node SDK.
 * All endpoints are auto-generated from the OpenAPI spec.
 */

import Zernio from "@zernio/node";

export type { Zernio };

function resolveZernioBaseUrl(): string | undefined {
  const raw = process.env.ZERNIO_API_BASE_URL?.trim();
  if (!raw) return undefined;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("ZERNIO_API_BASE_URL must be a valid absolute URL (for example https://zernio.com/api).");
  }

  const isLocalHost = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  // Guard against accidentally pointing production at a local mock server.
  if (process.env.NODE_ENV === "production" && isLocalHost) {
    throw new Error("ZERNIO_API_BASE_URL points to a local address in production. Use the real Zernio API URL.");
  }

  return url.toString().replace(/\/+$/, "");
}

export class ZernioApiError extends Error {
  status?: number;
  code?: string;

  constructor(message: string, opts?: { status?: number; code?: string; cause?: unknown }) {
    super(message);
    this.name = "ZernioApiError";
    this.status = opts?.status;
    this.code = opts?.code;
    if (opts?.cause !== undefined) (this as any).cause = opts.cause;
  }
}

/** Safe provider diagnostics for server logs; never includes API credentials. */
export function zernioErrorDiagnostics(err: unknown): { status: number | null; code: string | null; message: string | null } {
  const anyErr = err as any;
  const response = anyErr?.response ?? anyErr?.cause?.response;
  const status = typeof anyErr?.status === "number" ? anyErr.status : typeof anyErr?.statusCode === "number" ? anyErr.statusCode : typeof response?.status === "number" ? response.status : null;
  const code = typeof anyErr?.code === "string" ? anyErr.code : typeof anyErr?.error?.code === "string" ? anyErr.error.code : null;
  const message = typeof anyErr?.message === "string" ? anyErr.message : typeof anyErr?.error?.message === "string" ? anyErr.error.message : null;
  return { status, code, message: message ? message.replace(/(?:Bearer\s+|sk_[A-Za-z0-9_-]+|key_[A-Za-z0-9_-]+|ghp_[A-Za-z0-9_-]+)/gi, "[REDACTED]").slice(0, 500) : null };
}

export function normalizeZernioError(err: unknown): ZernioApiError {
  if (err instanceof ZernioApiError) return err;

  const anyErr = err as any;
  const status: number | undefined = typeof anyErr?.status === "number" ? anyErr.status : typeof anyErr?.statusCode === "number" ? anyErr.statusCode : undefined;
  const code: string | undefined = typeof anyErr?.code === "string" ? anyErr.code : undefined;
  const rawMessage = (typeof anyErr?.message === "string" && anyErr.message) || (typeof anyErr?.error === "string" && anyErr.error) || "";
  const lower = `${rawMessage} ${code || ""}`.toLowerCase();

  if (status === 401 || status === 403 || lower.includes("unauthorized") || lower.includes("invalid api key") || lower.includes("forbidden")) {
    return new ZernioApiError("Invalid Zernio API key or insufficient permissions.", { status, code, cause: err });
  }
  if (status === 429 || lower.includes("rate limit") || lower.includes("too many")) {
    return new ZernioApiError("Zernio API rate limit reached. Please wait and try again.", { status: status ?? 429, code, cause: err });
  }
  if (lower.includes("timeout") || code === "ETIMEDOUT" || code === "UND_ERR_CONNECT_TIMEOUT") {
    return new ZernioApiError("Zernio API request timed out. Check connectivity and try again.", { status, code, cause: err });
  }
  if (lower.includes("network") || lower.includes("fetch failed") || lower.includes("enotfound") || lower.includes("econn") || code === "ECONNREFUSED" || code === "ENOTFOUND") {
    return new ZernioApiError("Could not reach Zernio API. Check network/DNS and ZERNIO_API_BASE_URL.", { status, code, cause: err });
  }

  const message = rawMessage ? `Zernio API error: ${rawMessage}` : "Zernio API request failed.";
  return new ZernioApiError(message, { status, code, cause: err });
}

export function createZernioClient(apiKey: string): Zernio {
  const baseURL = resolveZernioBaseUrl();
  return new Zernio(baseURL ? { apiKey, baseURL } : { apiKey });
}
