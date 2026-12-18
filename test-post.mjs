import fs from 'fs';
import http from 'http';

const state = JSON.parse(fs.readFileSync('.e2e-state.json', 'utf8'));
const cookieValue = state.cookieValue;
const body = JSON.stringify({ label: 'gamma', apiKey: 'test-key-gamma' });

const options = {
  hostname: '127.0.0.1',
  port: 3000,
  path: '/api/v1/settings/zernio-keys',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Cookie': `sb-opfahfbxmczbfoijyqrh-auth-token=${cookieValue}`
  }
};

console.log('Sending POST to http://127.0.0.1:3000/api/v1/settings/zernio-keys');
console.log('Body:', body);

const req = http.request(options, (res) => {
  console.log('Status:', res.statusCode);
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    console.log('Response:', data);
  });
});

req.on('error', (e) => {
  console.error('Request error:', e.message);
});

req.write(body);
req.end();