import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const WEB = 'http://localhost:3000';
const API = 'http://localhost:4000';
const ARCHIVE = '/tmp/abarhost-deploy.tar.gz';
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
  const service = services.items.find((item) => item.name === 'Network Redis3');
  if (service) {
    projectId = project.id;
    serviceId = service.id;
    break;
  }
}
if (!projectId || !serviceId) throw new Error('deployable service not found');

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

await page.waitForSelector('text=استقرارها', { timeout: 15000 });
await page.waitForSelector('text=v1', { timeout: 15000 });
console.log('PASS deployment history visible');

await page.getByRole('button', { name: 'مشاهده لاگ ساخت' }).first().click();
const dialog = page.getByRole('dialog');
await dialog.getByText('Successfully built', { exact: false }).waitFor({ timeout: 15000 });
console.log('PASS build log visible');
await page.screenshot({ path: '/tmp/abarhost-verify/32-deployment-history.png', fullPage: true });
await dialog.getByRole('button', { name: 'بستن', exact: true }).last().click();

await page.locator('input[accept*=".tar.gz"]').setInputFiles(ARCHIVE);
await page.getByRole('button', { name: 'استقرار', exact: true }).click();
await page.getByText('استقرار در صف قرار گرفت.').waitFor({ timeout: 15000 });
console.log('PASS deployment queued from UI');

for (let attempt = 0; attempt < 60; attempt += 1) {
  const list = await (
    await fetch(
      `${API}/api/workspaces/${workspaceId}/projects/${projectId}/services/${serviceId}/deployments`,
      { headers: { Cookie: cookie } },
    )
  ).json();
  const latest = list.items[0];
  if (latest?.version === 'v2' && latest.status === 'SUCCEEDED') {
    console.log('PASS second deployment succeeded');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('text=v2', { timeout: 15000 });
    await page.waitForSelector('text=فعال', { timeout: 15000 });
    await page.screenshot({ path: '/tmp/abarhost-verify/33-deployment-v2.png', fullPage: true });
    console.log('console errors:', errors.length ? errors : 'none');
    await browser.close();
    process.exit(errors.length ? 1 : 0);
  }
  if (latest?.status === 'FAILED') throw new Error(`deployment failed: ${latest.errorMessage}`);
  await new Promise((resolve) => setTimeout(resolve, 2000));
}
throw new Error('deployment did not finish in time');
