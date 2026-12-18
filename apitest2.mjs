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
  console.log('Cookie has base64- prefix:', cookieValue.startsWith('base64-'));
  
  // Test 1: POST valid key
  console.log('\n--- Test 1: POST valid key (test-key-gamma) ---');
  const r1 = await request('POST', '/api/v1/settings/zernio-keys', { label: 'verify-gamma', apiKey: 'test-key-gamma' });
  console.log('Status:', r1.status);
  console.log('Body:', r1.body.slice(0, 300));
  
  // Test 2: GET keys
  console.log('\n--- Test 2: GET keys ---');
  const r2 = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', r2.status);
  console.log('Body:', r2.body);
  
  // Test 3: POST invalid key
  console.log('\n--- Test 3: POST invalid key ---');
  const r3 = await request('POST', '/api/v1/settings/zernio-keys', { label: 'bad', apiKey: 'invalid-key-12345' });
  console.log('Status:', r3.status);
  console.log('Body:', r3.body.slice(0, 300));
  
  // Test 4: DELETE a key
  console.log('\n--- Test 4: DELETE a key ---');
  // First add another key to have something to delete
  await request('POST', '/api/v1/settings/zernio-keys', { label: 'to-delete', apiKey: 'test-key-beta' });
  const r4 = await request('DELETE', '/api/v1/settings/zernio-keys?id=0a0b53b2-e6fb-4bc8-854b-133f5cf79eec');
  console.log('Status:', r4.status);
  console.log('Body:', r4.body);
}

run().catch(e => console.error('Fatal:', e));
