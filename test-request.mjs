const fs = require('fs');
const cookie = require('./.e2e-state.json').cookieValue;
const body = JSON.stringify({ label: 'gamma', apiKey: 'test-key-gamma' });

const postData = body;

const options = {
  hostname: '127.0.0.1',
  port: 3000,
  path: '/api/v1/settings/zernio-keys',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(postData),
    'Cookie': `sb-opfahfbxmczbfoijyqrh-auth-token=${cookie}`
  }
};

const req = require('http').request(options, (res) => {
  console.log('Status:', res.statusCode);
  let data = '';
  res.on('data', (chunk) => data += chunk);
  res.on('end', () => {
    console.log('Response:', data);
  });
});

req.on('error', (e) => console.error(e));
req.write(postData);
req.end();