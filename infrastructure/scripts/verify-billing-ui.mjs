import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const WEB = 'http://localhost:3000';
mkdirSync('/tmp/abarhost-verify', { recursive: true });

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1200 }, locale: 'fa-IR' });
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
await page.goto(`${WEB}/billing`, { waitUntil: 'networkidle' });

await page.getByText('اشتراک', { exact: true }).waitFor({ timeout: 15000 });
await page.getByText('صورتحساب‌ها', { exact: true }).waitFor({ timeout: 15000 });
console.log('PASS billing plans and invoices visible');

const choose = page.getByRole('button', { name: 'انتخاب طرح' }).first();
if (await choose.count()) {
  await choose.click();
  await page.getByText('طرح به‌روزرسانی شد.').waitFor({ timeout: 15000 });
  console.log('PASS plan selected from UI');
} else {
  console.log('PASS plan already selected');
}

await page.screenshot({ path: '/tmp/abarhost-verify/37-billing.png', fullPage: true });
console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
