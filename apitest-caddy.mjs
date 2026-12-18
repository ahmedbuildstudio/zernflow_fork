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
      port: 8080,
      path,
      method,
      headers: { 'Cookie': `${cookieName}=${cookieValue}` }
    };
    if (payload) {
      options.headers['Content-Type'] = 'application/json';
      options.headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  console.log('Testing via Caddy on port 8080...');
  
  // Test 1: GET keys
  console.log('\n--- GET keys via Caddy ---');
  const r1 = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', r1.status);
  console.log('Body:', r1.body);
  
  // Test 2: POST add key
  console.log('\n--- POST add key via Caddy ---');
  const r2 = await request('POST', '/api/v1/settings/zernio-keys', { label: 'caddy-test', apiKey: 'test-key-gamma' });
  console.log('Status:', r2.status);
  console.log('Body:', r2.body.slice(0, 300));
  
  // Test 3: Sync
  console.log('\n--- Sync via Caddy ---');
  const r3 = await request('POST', '/api/v1/channels/sync', {});
  console.log('Status:', r3.status);
  console.log('Body:', r3.body.slice(0, 300));
}

run().catch(e => console.error('Fatal:', e));