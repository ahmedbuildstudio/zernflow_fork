/**
 * Local-only mock of the Zernio endpoints used by Zernflow sync.
 * Started with ZERNIO_API_BASE_URL pointing at this server. No secrets here.
 */
import http from "node:http";

const PORT = Number(process.env.PORT || 4010);

const accountsByKey = {
  "test-key-alpha": [
    { _id: "acc-alpha-ig", platform: "instagram", username: "alpha.ig", displayName: "Alpha IG", profilePicture: null },
    { _id: "acc-alpha-fb", platform: "facebook", username: "alpha.fb", displayName: "Alpha FB", profilePicture: null },
    { _id: "acc-alpha-tg", platform: "telegram", username: "alpha.tg", displayName: "Alpha TG", profilePicture: null },
  ],
  "test-key-beta": [
    { _id: "acc-alpha-ig", platform: "instagram", username: "alpha.ig", displayName: "Alpha IG", profilePicture: null },
    { _id: "acc-beta-wa", platform: "whatsapp", username: "+15550000001", displayName: "Beta WA", profilePicture: null },
    { _id: "acc-beta-tw", platform: "twitter", username: "beta.tw", displayName: "Beta TW", profilePicture: null },
  ],
  "test-key-gamma": [
    { _id: "acc-gamma-rd", platform: "reddit", username: "gamma.rd", displayName: "Gamma RD", profilePicture: null },
    { _id: "acc-gamma-yt", platform: "youtube", username: "gamma.yt", displayName: "Gamma YT", profilePicture: null },
  ],
};

const webhookStore = new Map();

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function keyFromRequest(req) {
  const auth = req.headers.authorization || "";
  return auth.startsWith("Bearer ") ? auth.slice(7) : "";
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  const key = keyFromRequest(req);
  const path = url.pathname.replace(/^\/api/, "");

  if (path === "/v1/accounts" && req.method === "GET") {
    if (key === "test-key-fail") {
      return send(res, 429, { message: "Local mock: rate limit exceeded for this key" });
    }
    const accounts = accountsByKey[key];
    if (!accounts) return send(res, 401, { message: "Local mock: invalid API key" });
    return send(res, 200, { accounts, pagination: { page: 1, limit: 100, total: accounts.length, pages: 1 } });
  }

  if (path === "/v1/webhooks/settings" && req.method === "GET") {
    return send(res, 200, { webhooks: webhookStore.get(key) || [] });
  }

  if (path === "/v1/webhooks/settings" && (req.method === "POST" || req.method === "PUT")) {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let body = {};
    try { body = raw ? JSON.parse(raw) : {}; } catch {}
    const current = webhookStore.get(key) || [];
    const idx = current.findIndex((w) => w._id === body._id || w.name === body.name);
    const entry = { _id: body._id || `wh-${webhookStore.size + 1}`, ...body };
    if (idx >= 0) current[idx] = entry;
    else current.push(entry);
    webhookStore.set(key, current);
    return send(res, 200, { webhook: entry });
  }

  if (path === "/v1/inbox/conversations" && req.method === "GET") {
    return send(res, 200, { conversations: [] });
  }

  return send(res, 404, { message: `Local mock: unhandled ${req.method} ${path}` });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`zernio-mock listening on http://127.0.0.1:${PORT}`);
});
