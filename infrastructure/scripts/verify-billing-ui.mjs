import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const WEB = 'http://localhost:3000';
const API = 'http://localhost:4000';
mkdirSync('/tmp/abarhost-verify', { recursive: true });

const login = await fetch(`${API}/api/auth/login`, {
  method: 'POST',
  headers: { Origin: WEB, 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'owner@abarhost.local', password: 'AbarHost!2345' }),
});
if (!login.ok) throw new Error(`login failed: ${login.status}`);
const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
const me = await (await fetch(`${API}/api/auth/me`, { headers: { Cookie: cookie } })).json();
const workspaceId = me.workspaces[0].id;
const before = await (
  await fetch(`${API}/api/workspaces/${workspaceId}/billing`, { headers: { Cookie: cookie } })
).json();

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'fa-IR' });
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
await page.waitForSelector('text=شارژ کیف پول', { timeout: 15000 });
console.log('PASS billing page loaded');

await page.locator('#topup-amount').fill('100000');
await page.getByRole('button', { name: 'ایجاد پرداخت آزمایشی' }).click();
await page.waitForSelector('text=درگاه پرداخت آزمایشی', { timeout: 15000 });
console.log('PASS simulated payment created');
await page.getByRole('button', { name: 'پرداخت موفق' }).click();
await page.waitForSelector('text=پرداخت با موفقیت ثبت شد.', { timeout: 15000 });
console.log('PASS simulator success settled');

const after = await (
  await fetch(`${API}/api/workspaces/${workspaceId}/billing`, { headers: { Cookie: cookie } })
).json();
const delta = Number(after.balanceIrr) - Number(before.balanceIrr);
if (delta !== 1_000_000) throw new Error(`expected +1000000 IRR, got ${delta}`);
if (!after.payments.some((payment) => payment.status === 'SUCCEEDED')) {
  throw new Error('succeeded payment missing from history');
}
console.log('PASS wallet balance and history updated');
await page.screenshot({ path: '/tmp/abarhost-verify/29-billing-simulator.png', fullPage: true });
console.log('console errors:', errors.length ? errors : 'none');

await browser.close();
if (errors.length) process.exit(1);
