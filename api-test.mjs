import fs from 'fs';
import http from 'http';

const state = JSON.parse(fs.readFileSync('.e2e-state.json', 'utf8'));
const cookieValue = state.cookieValue;
const cookieName = state.cookieName || 'sb-opfahfbxmczbfoijyqrh-auth-token';

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: '127.0.0.1',
      port: 3000,
      path,
      method,
      headers: {
        'Cookie': `${cookieName}=${cookieValue}`
      }
    };
    if (payload) {
      options.headers['Content-Type'] = 'application/json';
      options.headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        resolve({ status: res.statusCode, body: data });
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

const method = process.argv[2] || 'GET';
const path = process.argv[3] || '/api/v1/settings/zernio-keys';
let body;
// argv[4] is base64-encoded JSON body (avoids shell quoting)
if (process.argv[4]) {
  try {
    body = JSON.parse(Buffer.from(process.argv[4], 'base64').toString('utf8'));
  } catch (e) {
    // Not a base64-encoded JSON body; maybe it's an id string for DELETE
    // We'll treat it as raw body only if method is POST/PUT
    // For DELETE, argv[4] is the id value to append as query param
    if (method !== 'DELETE') {
      console.error('Invalid base64 body:', process.argv[4]);
      process.exit(1);
    }
    // For DELETE, append id as query param
    const baseId = process.argv[4] || '';
    const separator = path.includes('?') ? '&' : '?';
    path = `${path}${separator}id=${baseId}`;
    body = null;
  }
}

console.log(`>>> ${method} ${path}${body ? ` ${JSON.stringify(body)}` : ''}`);
try {
  const r = await request(method, path, body);
  console.log('Status:', r.status);
  console.log('Body:', r.body);
} catch (e) {
  console.error('Error:', e.message);
}
