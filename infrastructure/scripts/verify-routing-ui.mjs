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

await page.getByText('مسیردهی عمومی', { exact: true }).waitFor({ timeout: 15000 });
await page.getByText('node-demo.abarhost.test', { exact: true }).waitFor({ timeout: 15000 });
await page.getByText('TLS: ISSUED', { exact: false }).first().waitFor({ timeout: 15000 });
console.log('PASS exposure and certificate state visible');

const renew = page.getByRole('button', { name: 'تمدید گواهی' }).first();
await renew.click();
await page.getByText('گواهی TLS با موفقیت صادر شد.').waitFor({ timeout: 60000 });
console.log('PASS certificate renewal from UI');

await page.getByRole('button', { name: 'گواهی سفارشی' }).first().click();
const dialog = page.getByRole('dialog');
await dialog.getByText('گواهی و کلید خصوصی معتبر را بارگذاری کنید', { exact: false }).waitFor();
await dialog.getByRole('button', { name: 'بستن', exact: true }).last().click();
console.log('PASS custom certificate dialog opens');

await page.getByRole('button', { name: 'غیرفعال‌سازی مسیردهی عمومی' }).click();
await page.getByText('مسیردهی عمومی غیرفعال شد.').waitFor({ timeout: 15000 });
await page.getByRole('button', { name: 'فعال‌سازی مسیردهی عمومی' }).waitFor({ timeout: 15000 });
await page.getByRole('button', { name: 'فعال‌سازی مسیردهی عمومی' }).click();
await page.getByText('مسیردهی عمومی فعال شد.').waitFor({ timeout: 15000 });
console.log('PASS exposure toggle from UI');

await page.screenshot({ path: '/tmp/abarhost-verify/34-routing-tls.png', fullPage: true });
console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
