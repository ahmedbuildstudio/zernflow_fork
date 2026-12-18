import fs from 'fs';
import http from 'http';

const state = JSON.parse(fs.readFileSync('.e2e-state.json', 'utf8'));
const cookieValue = state.cookieValue;
const cookieName = state.cookieName || 'sb-opfahfbxmczbfoijyqrh-auth-token';

console.log('Cookie name:', cookieName);
console.log('Cookie value (first 50):', cookieValue.substring(0, 50));
console.log('Cookie has base64- prefix:', cookieValue.startsWith('base64-'));

function request(method, path, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      hostname: '127.0.0.1',
      port: 8080,
      path,
      method,
      headers: { 
        'Cookie': `${cookieName}=${cookieValue}`,
        'User-Agent': 'test-client'
      }
    };
    if (payload) {
      options.headers['Content-Type'] = 'application/json';
      options.headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve({ 
        status: res.statusCode, 
        body: data,
        headers: res.headers
      }));
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  console.log('\n--- Test 1: GET keys via Caddy ---');
  const r1 = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', r1.status);
  console.log('Body:', r1.body);
  console.log('Set-Cookie headers:', r1.headers['set-cookie']);
  
  console.log('\n--- Test 2: GET keys again via Caddy ---');
  const r2 = await request('GET', '/api/v1/settings/zernio-keys');
  console.log('Status:', r2.status);
  console.log('Body:', r2.body);
  
  console.log('\n--- Test 3: Direct to 3000 for comparison ---');
  // Direct to 3000
  const directOptions = {
    hostname: '127.0.0.1',
    port: 3000,
    path: '/api/v1/settings/zernio-keys',
    method: 'GET',
    headers: { 'Cookie': `${cookieName}=${cookieValue}` }
  };
  const r3 = await new Promise((resolve, reject) => {
    const req = http.request(directOptions, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: data }));
    });
    req.on('error', reject);
    req.end();
  });
  console.log('Status:', r3.status);
  console.log('Body:', r3.body);
}

run().catch(e => console.error('Fatal:', e));