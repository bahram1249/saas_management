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
  const pg = services.items.find((item) => item.name === 'Real PostgreSQL');
  if (pg) {
    projectId = project.id;
    serviceId = pg.id;
    break;
  }
}
if (!projectId || !serviceId) throw new Error('PostgreSQL service not found');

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
await page.goto(`${WEB}/projects/${projectId}/services/${serviceId}`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: 'مرور فایل‌ها' }).first().click();

const dialog = page.getByRole('dialog');
await dialog.getByText('مرور فایل‌های والیوم').waitFor({ timeout: 15000 });
await dialog.getByText('PG_VERSION', { exact: true }).waitFor({ timeout: 20000 });
console.log('PASS volume file list loaded');

await dialog.getByRole('button', { name: /PG_VERSION/ }).click();
await page.waitForFunction(
  () => document.querySelector('dialog textarea')?.value?.length,
  undefined,
  { timeout: 15000 },
);
const version = await dialog.locator('textarea').inputValue();
if (!version.trim()) throw new Error('PG_VERSION content empty');
console.log('PASS file read:', version.trim());

await dialog.locator('input[type=file]').setInputFiles({
  name: 'hello-ui.txt',
  mimeType: 'text/plain',
  buffer: Buffer.from('hello from the file browser'),
});
await page.getByText('فایل بارگذاری شد.').waitFor({ timeout: 20000 });
await dialog.getByText('hello-ui.txt', { exact: true }).waitFor({ timeout: 15000 });
console.log('PASS file upload');

await dialog.getByRole('button', { name: /hello-ui\.txt/ }).click();
await page.waitForFunction(
  () =>
    document.querySelector('dialog textarea')?.value === 'hello from the file browser',
  undefined,
  { timeout: 15000 },
);
console.log('PASS uploaded file read');

await dialog.getByRole('button', { name: 'حذف', exact: true }).click();
await dialog.getByRole('button', { name: 'تأیید حذف' }).click();
await page.getByText('فایل حذف شد.').waitFor({ timeout: 20000 });
await dialog.getByText('hello-ui.txt', { exact: true }).waitFor({ state: 'detached', timeout: 15000 });
console.log('PASS file delete');

await page.screenshot({ path: '/tmp/abarhost-verify/30-volume-file-browser.png', fullPage: true });
console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
if (errors.length) process.exit(1);
