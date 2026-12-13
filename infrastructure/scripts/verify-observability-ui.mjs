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
  const service = services.items.find((item) => item.name === 'Node Demo');
  if (service) {
    projectId = project.id;
    serviceId = service.id;
    break;
  }
}
if (!projectId || !serviceId) throw new Error('Node Demo service not found');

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
await page.goto(`${WEB}/projects/${projectId}/services/${serviceId}`, { waitUntil: 'networkidle' });

await page.getByText('مشاهده‌پذیری', { exact: true }).waitFor({ timeout: 15000 });
await page.getByRole('button', { name: 'دریافت لاگ‌ها' }).click();
await page.getByText('لاگ‌ها دریافت شدند.').waitFor({ timeout: 30000 });
await page.getByText('listening on 3000', { exact: false }).waitFor({ timeout: 15000 });
console.log('PASS logs fetched and displayed');

await page.getByRole('button', { name: 'نمونه‌گیری منابع' }).click();
await page.getByText('نمونه منابع ثبت شد.').waitFor({ timeout: 30000 });
await page.getByText('پردازنده', { exact: true }).waitFor({ timeout: 15000 });
console.log('PASS metrics sampled and chart shown');

await page.getByRole('button', { name: 'ترمینال', exact: true }).click();
await page.locator('.xterm').waitFor({ timeout: 15000 });
await page.getByText('دستورها داخل همین کانتینر اجرا می‌شوند', { exact: false }).waitFor({ timeout: 15000 });
await page.waitForTimeout(2000);
await page.keyboard.type('echo ui-terminal-ok');
await page.keyboard.press('Enter');
await page.waitForTimeout(3000);
await page.screenshot({ path: '/tmp/abarhost-verify/35-observability.png', fullPage: false });
await page.locator('button[aria-label="بستن"]:visible').last().click();
console.log('PASS terminal dialog opened and command sent');

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
