/** Local-only helper that lets the browser automation read the generated test session without printing it. */
import fs from "node:fs";
import http from "node:http";

const PORT = Number(process.env.PORT || 4011);
http
  .createServer((req, res) => {
    if (req.url !== "/state") {
      res.writeHead(404).end();
      return;
    }
    try {
      const state = JSON.parse(fs.readFileSync(".e2e-state.json", "utf8"));
      const payload = JSON.stringify({
        email: state.email,
        password: state.password,
        cookieName: state.cookieName,
        cookieValue: state.cookieValue,
      });
      res.writeHead(200, { "content-type": "application/json", "content-length": Buffer.byteLength(payload) });
      res.end(payload);
    } catch {
      res.writeHead(500).end();
    }
  })
  .listen(PORT, "127.0.0.1", () => console.log(`e2e-state-server listening on ${PORT}`));
