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
const projects = await (
  await fetch(`${API}/api/workspaces/${workspaceId}/projects`, { headers: { Cookie: cookie } })
).json();
let projectId = null;
let serviceId = null;
for (const project of projects.items) {
  const services = await (
    await fetch(`${API}/api/workspaces/${workspaceId}/projects/${project.id}/services`, {
      headers: { Cookie: cookie },
    })
  ).json();
  const service = services.items.find((item) => item.name === 'Real PostgreSQL');
  if (service) {
    projectId = project.id;
    serviceId = service.id;
    break;
  }
}
if (!projectId || !serviceId) throw new Error('Real PostgreSQL service not found');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1300 }, locale: 'fa-IR' });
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
await page.goto(`${WEB}/projects/${projectId}/services/${serviceId}`, { waitUntil: 'networkidle' });

await page.getByText('پشتیبان‌گیری', { exact: true }).waitFor({ timeout: 15000 });
await page.getByRole('button', { name: 'ایجاد نسخه پشتیبان' }).click();
await page.getByText('نسخه پشتیبان در صف قرار گرفت.').waitFor({ timeout: 15000 });
console.log('PASS backup queued from UI');

let succeeded = false;
for (let attempt = 0; attempt < 60; attempt += 1) {
  const list = await (
    await fetch(
      `${API}/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/backups`,
      { headers: { Cookie: cookie } },
    )
  ).json();
  if (list.items[0]?.status === 'SUCCEEDED') {
    succeeded = true;
    break;
  }
  if (list.items[0]?.status === 'FAILED') throw new Error(list.items[0].errorMessage);
  await page.waitForTimeout(2000);
}
if (!succeeded) throw new Error('backup did not succeed in time');
await page.reload({ waitUntil: 'networkidle' });
await page.getByText('موفق', { exact: true }).first().waitFor({ timeout: 15000 });
console.log('PASS backup succeeded and is visible');

await page.getByRole('button', { name: 'بازگردانی', exact: true }).first().click();
await page.getByText('داده‌های فعلی جایگزین می‌شوند', { exact: false }).waitFor({ timeout: 15000 });
await page.getByRole('button', { name: 'انصراف' }).click();
console.log('PASS restore confirmation opens');

await page.getByRole('button', { name: 'ایجاد نسخه پشتیبان' }).waitFor();
const interval = page.locator('#backup-interval');
await interval.fill('12');
await page.getByRole('button', { name: 'ذخیره تغییرات', exact: true }).last().click();
await page.getByText('زمان‌بندی پشتیبان‌گیری ذخیره شد.').waitFor({ timeout: 15000 });
console.log('PASS backup policy saved from UI');

await page.screenshot({ path: '/tmp/abarhost-verify/36-backups.png', fullPage: true });
console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
