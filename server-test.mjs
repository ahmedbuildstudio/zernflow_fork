import fs from 'fs';
import http from 'http';

// Read the session cookie
const stateStr = fs.readFileSync('.e2e-state.json', 'utf8');
const state = JSON.parse(stateStr);
const cookieValue = state.cookieValue;
const cookieName = state.cookieName || 'sb-opfahfbxmczbfoijyqrh-auth-token';

console.log('Cookie prefix check:', cookieValue.startsWith('base64-') ? 'OK (has base64- prefix)' : 'MISSING base64- prefix');
console.log('Testing against http://127.0.0.1:3000');

// Helper function
function makeRequest(method, path, bodyObj) {
  return new Promise((resolve, reject) => {
    const payload = bodyObj ? JSON.stringify(bodyObj) : null;
    const options = {
      hostname: '127.0.0.1',
      port: 3000,
      path: path,
      method: method,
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

async function runTests() {
  // Test 1: GET keys
  console.log('\n=== Test 1: GET /api/v1/settings/zernio-keys ===');
  const t1 = await makeRequest('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', t1.status);
  console.log('Body:', t1.body);
  
  // Test 2: POST valid key
  console.log('\n=== Test 2: POST valid key ===');
  const t2 = await makeRequest('POST', '/api/v1/settings/zernio-keys', { label: 'verify-gamma', apiKey: 'test-key-gamma' });
  console.log('Status:', t2.status);
  console.log('Body:', t2.body.slice(0, 200));
  
  // Test 3: POST invalid key
  console.log('\n=== Test 3: POST invalid key ===');
  const t3 = await makeRequest('POST', '/api/v1/settings/zernio-keys', { label: 'bad', apiKey: 'invalid-key-12345' });
  console.log('Status:', t3.status);
  console.log('Body:', t3.body.slice(0, 200));
  
  // Test 4: GET keys again (should have the new key now)
  console.log('\n=== Test 4: GET keys after add ===');
  const t4 = await makeRequest('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', t4.status);
  console.log('Body:', t4.body);
}

runTests().catch(console.error);
