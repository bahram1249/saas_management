import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const WEB = 'http://localhost:3000';
const API = 'http://localhost:4000';
const MAILPIT = 'http://localhost:8025';
const email = `verify-ui-${Date.now()}@abarhost.local`;
mkdirSync('/tmp/abarhost-verify', { recursive: true });

const registration = await fetch(`${API}/api/auth/register`, {
  method: 'POST',
  headers: { Origin: WEB, 'Content-Type': 'application/json' },
  body: JSON.stringify({ name: 'Verify UI', email, password: 'AbarHost!2345' }),
});
if (!registration.ok) throw new Error(`register failed: ${registration.status}`);

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' });
const page = await context.newPage();
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(error.message));

await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
await page.locator('#email').fill(email);
await page.locator('#password').fill('AbarHost!2345');
await page.getByRole('button', { name: 'ورود', exact: true }).click();
await page.waitForURL('**/dashboard');

await page.waitForSelector('text=ایمیل شما تأیید نشده است', { timeout: 15000 });
console.log('PASS unverified banner shown');
await page.screenshot({ path: '/tmp/abarhost-verify/26-email-verification-banner.png', fullPage: true });

const before = await mailCount(email);
await page.getByRole('button', { name: 'ارسال دوباره ایمیل' }).click();
await page.waitForSelector('text=ایمیل تأیید ارسال شد.', { timeout: 15000 });
console.log('PASS resend requested');

const message = await waitForMail(email, before);
const token = verificationToken(message);
await page.goto(`${WEB}/verify-email?token=${encodeURIComponent(token)}`, { waitUntil: 'networkidle' });
await page.waitForSelector('text=ایمیل تأیید شد', { timeout: 15000 });
console.log('PASS email verified page');
await page.screenshot({ path: '/tmp/abarhost-verify/27-email-verified.png', fullPage: true });

await page.goto(`${WEB}/dashboard`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1000);
const banners = await page.getByText('ایمیل شما تأیید نشده است').count();
if (banners !== 0) throw new Error('verification banner still visible after verification');
console.log('PASS banner removed after verification');
console.log('console errors:', errors.length ? errors : 'none');

await browser.close();
if (errors.length) process.exit(1);

async function mailMessages() {
  const response = await fetch(`${MAILPIT}/api/v1/messages`);
  if (!response.ok) throw new Error(`mailpit failed: ${response.status}`);
  return (await response.json()).messages ?? [];
}

async function mailCount(address) {
  const messages = await mailMessages();
  return messages.filter((message) =>
    (message.To ?? []).some((recipient) => recipient.Address === address),
  ).length;
}

async function waitForMail(address, previous) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const messages = await mailMessages();
    const matching = messages.filter((message) =>
      (message.To ?? []).some((recipient) => recipient.Address === address),
    );
    if (matching.length > previous) {
      const detail = await fetch(`${MAILPIT}/api/v1/message/${matching[0].ID}`);
      if (!detail.ok) throw new Error(`mailpit message failed: ${detail.status}`);
      return detail.json();
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('verification email did not arrive');
}

function verificationToken(message) {
  const body = `${message.HTML ?? ''}\n${message.Text ?? ''}`;
  const match = body.match(/\/verify-email\?token=([A-Za-z0-9_-]+)/);
  if (!match) throw new Error('verification token missing from email');
  if (!String(message.Subject).includes('تأیید ایمیل')) throw new Error('unexpected email subject');
  return match[1];
}
