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
  console.log('=== FULL E2E FLOW ===\n');
  
  // Step 1: Initial state - GET keys
  console.log('--- Step 1: GET keys (initial) ---');
  const r1 = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', r1.status);
  console.log('Body:', r1.body);
  
  // Step 2: POST add key 1 (gamma)
  console.log('\n--- Step 2: POST add key gamma ---');
  const r2 = await request('POST', '/api/v1/settings/zernio-keys', { label: 'gamma', apiKey: 'test-key-gamma' });
  console.log('Status:', r2.status);
  console.log('Body:', r2.body.slice(0, 300));
  
  // Step 3: POST add key 2 (alpha)
  console.log('\n--- Step 3: POST add key alpha ---');
  const r3 = await request('POST', '/api/v1/settings/zernio-keys', { label: 'alpha', apiKey: 'test-key-alpha' });
  console.log('Status:', r3.status);
  console.log('Body:', r3.body.slice(0, 300));
  
  // Step 4: POST add key 3 (beta)
  console.log('\n--- Step 4: POST add key beta ---');
  const r4 = await request('POST', '/api/v1/settings/zernio-keys', { label: 'beta', apiKey: 'test-key-beta' });
  console.log('Status:', r4.status);
  console.log('Body:', r4.body.slice(0, 300));
  
  // Step 5: GET all keys
  console.log('\n--- Step 5: GET all keys (3 keys) ---');
  const r5 = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', r5.status);
  console.log('Body:', r5.body);
  
  // Step 6: Sync all keys
  console.log('\n--- Step 6: Sync all keys ---');
  const r6 = await request('POST', '/api/v1/channels/sync', {});
  console.log('Status:', r6.status);
  console.log('Body:', r6.body.slice(0, 500));
  
  // Step 7: DELETE one key (get the beta key ID first)
  const keysData = JSON.parse(r5.body);
  const betaKey = keysData.keys.find(k => k.label === 'beta');
  if (betaKey) {
    console.log('\n--- Step 7: DELETE key beta ---');
    const r7 = await request('DELETE', `/api/v1/settings/zernio-keys?id=${betaKey.id}`);
    console.log('Status:', r7.status);
    console.log('Body:', r7.body);
  }
  
  // Step 8: GET remaining keys
  console.log('\n--- Step 8: GET keys after deleting beta ---');
  const r8 = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', r8.status);
  console.log('Body:', r8.body);
  
  // Step 9: DELETE all remaining keys one by one
  const keysData2 = JSON.parse(r8.body);
  for (const key of keysData2.keys) {
    console.log(`\n--- Step 9: DELETE key ${key.label} ---`);
    const r9 = await request('DELETE', `/api/v1/settings/zernio-keys?id=${key.id}`);
    console.log('Status:', r9.status);
    console.log('Body:', r9.body);
  }
  
  // Step 10: GET keys (should be empty)
  console.log('\n--- Step 10: GET keys (should be empty) ---');
  const r10 = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', r10.status);
  console.log('Body:', r10.body);
  
  // Step 11: Sync with 0 keys
  console.log('\n--- Step 11: Sync with 0 keys ---');
  const r11 = await request('POST', '/api/v1/channels/sync', {});
  console.log('Status:', r11.status);
  console.log('Body:', r11.body.slice(0, 500));
  
  // Step 12: Add a key again
  console.log('\n--- Step 12: Add key gamma again ---');
  const r12 = await request('POST', '/api/v1/settings/zernio-keys', { label: 'gamma', apiKey: 'test-key-gamma' });
  console.log('Status:', r12.status);
  console.log('Body:', r12.body.slice(0, 300));
  
  // Step 13: Sync again
  console.log('\n--- Step 13: Sync after adding key ---');
  const r13 = await request('POST', '/api/v1/channels/sync', {});
  console.log('Status:', r13.status);
  console.log('Body:', r13.body.slice(0, 500));
  
  // Step 14: GET keys final
  console.log('\n--- Step 14: GET keys final ---');
  const r14 = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', r14.status);
  console.log('Body:', r14.body);
  
  console.log('\n=== E2E FLOW COMPLETE ===');
}

run().catch(e => console.error('Fatal:', e));