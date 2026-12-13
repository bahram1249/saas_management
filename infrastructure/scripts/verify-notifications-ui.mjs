import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const WEB = 'http://localhost:3000';
mkdirSync('/tmp/abarhost-verify', { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' });
const page = await context.newPage();
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(error.message));

await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
await page.locator('#email').fill('owner@abarhost.local');
await page.locator('#password').fill('AbarHost!2345');
await page.getByRole('button', { name: 'ورود', exact: true }).click();
await page.waitForURL('**/dashboard');
await page.goto(`${WEB}/notifications`, { waitUntil: 'networkidle' });

await page.waitForSelector('text=سرویس ناسالم شد', { timeout: 15000 });
await page.waitForSelector('text=Broken Notify', { timeout: 15000 });
console.log('PASS failure notification visible');

await page.getByRole('button', { name: 'خوانده شد' }).first().click();
await page.waitForSelector('text=همه اعلان‌ها خوانده شده‌اند.', { timeout: 15000 });
console.log('PASS notification marked read');

await page.screenshot({ path: '/tmp/abarhost-verify/31-notifications.png', fullPage: true });
console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
if (errors.length) process.exit(1);
