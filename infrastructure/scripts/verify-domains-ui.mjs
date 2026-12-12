import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const WEB = 'http://localhost:3000';
const API = 'http://localhost:4000';
const ZONE = 'infrastructure/docker/coredns/zones/db.abarhost.test';
const fqdn = `ui-${Date.now()}.abarhost.test`;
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
let projectId;
let serviceId;
for (const project of projects.items) {
  const services = await (
    await fetch(`${API}/api/workspaces/${workspaceId}/projects/${project.id}/services`, {
      headers: { Cookie: cookie },
    })
  ).json();
  if (services.items.length > 0) {
    projectId = project.id;
    serviceId = services.items[0].id;
    break;
  }
}
if (!projectId || !serviceId) throw new Error('no existing service found for the domain UI check');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 1100 }, locale: 'fa-IR' });
const page = await context.newPage();
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(error.message));

let domainId = null;
try {
  await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
  await page.locator('#email').fill('owner@abarhost.local');
  await page.locator('#password').fill('AbarHost!2345');
  await page.getByRole('button', { name: 'ورود', exact: true }).click();
  await page.waitForURL('**/dashboard');
  await page.goto(`${WEB}/projects/${projectId}/services/${serviceId}`, { waitUntil: 'networkidle' });

  await page.waitForSelector('text=دامنه‌ها', { timeout: 15000 });
  await page.getByRole('button', { name: 'افزودن دامنه' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#domain-fqdn').fill(fqdn);
  await dialog.getByRole('button', { name: 'ایجاد' }).click();
  await page.waitForSelector('text=دامنه ثبت شد؛ رکورد DNS را اضافه کنید.', { timeout: 15000 });
  console.log('PASS domain claim created from UI');

  const domains = await (
    await fetch(`${API}/api/workspaces/${workspaceId}/domains`, { headers: { Cookie: cookie } })
  ).json();
  const domain = domains.items.find((item) => item.fqdn === fqdn);
  if (!domain) throw new Error('created domain not found');
  domainId = domain.id;

  await page.waitForSelector(`text=${domain.verification.value}`, { timeout: 10000 });
  console.log('PASS TXT record shown in UI');

  const zone = readFileSync(ZONE, 'utf8');
  const bumped = zone.replace(/\((\d+) /, (_, serial) => `(${Number(serial) + 1} `);
  writeFileSync(ZONE, `${bumped.trimEnd()}\n${domain.verification.name}. 60 IN TXT "${domain.verification.value}"\n`);
  execFileSync('docker', ['restart', 'abarhost-coredns'], { stdio: 'ignore' });
  await new Promise((resolve) => setTimeout(resolve, 2500));

  await page.getByRole('button', { name: 'تأیید دامنه' }).first().click();
  await page.waitForSelector('text=دامنه با موفقیت تأیید شد.', { timeout: 15000 });
  await page.waitForSelector('text=تأییدشده', { timeout: 15000 });
  console.log('PASS domain verified from UI');
  await page.screenshot({ path: '/tmp/abarhost-verify/28-domain-verified.png', fullPage: true });

  console.log('console errors:', errors.length ? errors : 'none');
  if (errors.length) process.exitCode = 1;
} finally {
  if (domainId) {
    await fetch(`${API}/api/workspaces/${workspaceId}/domains/${domainId}`, {
      method: 'DELETE',
      headers: { Cookie: cookie, Origin: WEB },
    }).catch(() => undefined);
  }
  const zone = readFileSync(ZONE, 'utf8');
  writeFileSync(
    ZONE,
    zone
      .split('\n')
      .filter((line) => !line.includes(`_abarhost.${fqdn}`))
      .join('\n'),
  );
  execFileSync('docker', ['restart', 'abarhost-coredns'], { stdio: 'ignore' });
  await browser.close();
}
