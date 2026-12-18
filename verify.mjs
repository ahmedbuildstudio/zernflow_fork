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

// Test 1: POST with valid key
const body1 = { label: 'test-beta', apiKey: 'test-key-beta' };
console.log('Test 1: POST valid key');
try {
  const r = await request('POST', '/api/v1/settings/zernio-keys', body1);
  console.log('  Status:', r.status);
  console.log('  Body:', r.body.slice(0, 200));
} catch(e) { console.error('  Error:', e.message); }

// Test 2: GET keys
console.log('\nTest 2: GET keys');
try {
  const r = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('  Status:', r.status);
  console.log('  Body:', r.body);
} catch(e) { console.error('  Error:', e.message); }

// Test 3: POST invalid key
console.log('\nTest 3: POST invalid key');
try {
  const r = await request('POST', '/api/v1/settings/zernio-keys', { label: 'bad', apiKey: 'invalid-key-12345' });
  console.log('  Status:', r.status);
  console.log('  Body:', r.body);
} catch(e) { console.error('  Error:', e.message); }
