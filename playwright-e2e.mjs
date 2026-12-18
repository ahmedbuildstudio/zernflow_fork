import { chromium } from 'playwright';
import fs from 'fs';

const state = JSON.parse(fs.readFileSync('.e2e-state.json', 'utf8'));
const cookieValue = state.cookieValue;
const cookieName = state.cookieName || 'sb-opfahfbxmczbfoijyqrh-auth-token';
const baseUrl = 'http://127.0.0.1:8080';

async function run() {
  console.log('Starting Playwright E2E test...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  
  // Set the auth cookie
  await context.addCookies([{
    name: cookieName,
    value: cookieValue,
    domain: '127.0.0.1',
    path: '/',
    httpOnly: true,
    secure: false,
    sameSite: 'Lax'
  }]);
  
  const page = await context.newPage();
  
  // Step 1: Open Settings page
  console.log('\n--- Step 1: Open Settings page ---');
  await page.goto(`${baseUrl}/dashboard/settings`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'screenshots/01-settings-page.png', fullPage: true });
  console.log('Screenshot saved: screenshots/01-settings-page.png');
  
  // Step 2: Add a Zernio key
  console.log('\n--- Step 2: Add Zernio key ---');
  const addKeyInput = page.locator('input[placeholder*="label" i], input[name*="label" i]').first();
  const apiKeyInput = page.locator('input[placeholder*="api" i], input[name*="api" i]').first();
  
  // Try to find the inputs
  const inputs = await page.locator('input').all();
  console.log(`Found ${inputs.length} input fields`);
  for (let i = 0; i < inputs.length; i++) {
    const ph = await inputs[i].getAttribute('placeholder');
    const name = await inputs[i].getAttribute('name');
    console.log(`  Input ${i}: placeholder="${ph}", name="${name}"`);
  }
  
  await page.waitForTimeout(1000);
  
  // Step 3: Click Sync
  console.log('\n--- Step 3: Click Sync All ---');
  const syncBtn = page.locator('button:has-text("Sync")').first();
  await syncBtn.click();
  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'screenshots/02-after-sync.png', fullPage: true });
  console.log('Screenshot saved: screenshots/02-after-sync.png');
  
  // Step 4: Open Channels page
  console.log('\n--- Step 4: Open Channels page ---');
  await page.goto(`${baseUrl}/dashboard/channels`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'screenshots/03-channels-page.png', fullPage: true });
  console.log('Screenshot saved: screenshots/03-channels-page.png');
  
  // Step 5: Delete a key
  console.log('\n--- Step 5: Delete a key ---');
  await page.goto(`${baseUrl}/dashboard/settings`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(1000);
  const deleteBtn = page.locator('button:has-text("Delete")').first();
  if (await deleteBtn.isVisible()) {
    await deleteBtn.click();
    await page.waitForTimeout(2000);
  }
  await page.screenshot({ path: 'screenshots/04-after-delete.png', fullPage: true });
  console.log('Screenshot saved: screenshots/04-after-delete.png');
  
  // Step 6: Open Channels page again (should show no connected platforms)
  console.log('\n--- Step 6: Channels page after delete ---');
  await page.goto(`${baseUrl}/dashboard/channels`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'screenshots/05-channels-after-delete.png', fullPage: true });
  console.log('Screenshot saved: screenshots/05-channels-after-delete.png');
  
  await browser.close();
  console.log('\nPlaywright E2E test complete!');
}

run().catch(e => {
  console.error('Playwright error:', e);
  process.exit(1);
});