/**
 * Creates an isolated test user + workspace in the configured Supabase project.
 * Writes credentials/session metadata to .e2e-state.json (gitignored by local
 * convention); it never prints secrets.
 */
import fs from "node:fs";
import crypto from "node:crypto";

const env = {};
for (const file of [".env", ".env.local"]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].replace(/^"(.*)"$/, "$1");
  }
}

const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anon = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const service = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !anon || !service) throw new Error("Missing Supabase env values");

const suffix = crypto.randomBytes(4).toString("hex");
const email = `zernflow-e2e-${suffix}@example.test`;
const password = `E2e_${crypto.randomBytes(18).toString("base64url")}`;
const slug = `e2e-${suffix}`;
const serviceHeaders = {
  apikey: service,
  Authorization: `Bearer ${service}`,
  "Content-Type": "application/json",
};

async function request(path, init = {}) {
  const res = await fetch(`${url}${path}`, init);
  const text = await res.text();
  let body;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) throw new Error(`${init.method || "GET"} ${path} -> ${res.status}: ${JSON.stringify(body).slice(0, 400)}`);
  return body;
}

const user = await request("/auth/v1/admin/users", {
  method: "POST",
  headers: serviceHeaders,
  body: JSON.stringify({ email, password, email_confirm: true }),
});

const workspaces = await request("/rest/v1/workspaces", {
  method: "POST",
  headers: { ...serviceHeaders, Prefer: "return=representation" },
  body: JSON.stringify({ name: "E2E Test Workspace", slug, global_keywords: [] }),
});
const workspace = Array.isArray(workspaces) ? workspaces[0] : workspaces;

await request("/rest/v1/workspace_members", {
  method: "POST",
  headers: { ...serviceHeaders, Prefer: "return=representation" },
  body: JSON.stringify({ workspace_id: workspace.id, user_id: user.id, role: "owner" }),
});

const session = await request("/auth/v1/token?grant_type=password", {
  method: "POST",
  headers: { apikey: anon, "Content-Type": "application/json" },
  body: JSON.stringify({ email, password }),
});

const projectRef = new URL(url).hostname.split(".")[0];
const cookieName = `sb-${projectRef}-auth-token`;
// Supabase SSR expects base64url-encoded session with "base64-" prefix
const cookieValue = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;

fs.writeFileSync(".e2e-state.json", JSON.stringify({
  email,
  password,
  userId: user.id,
  workspaceId: workspace.id,
  cookieName,
  cookieValue,
}, null, 2), { mode: 0o600 });

console.log(JSON.stringify({
  ok: true,
  userId: user.id,
  workspaceId: workspace.id,
  cookieName,
  cookieLength: cookieValue.length,
}, null, 2));
