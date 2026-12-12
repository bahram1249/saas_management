import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const WEB = process.env.WEB_URL ?? 'http://localhost:3000';
const ADMIN = process.env.ADMIN_URL ?? 'http://localhost:3101';
const OUT = process.env.VERIFY_OUT ?? '/tmp/abarhost-verify';
const OWNER = { email: 'owner@abarhost.local', password: 'AbarHost!2345' };
const ADMIN_USER = { email: 'admin@abarhost.local', password: 'AbarHost!2345' };

await mkdir(OUT, { recursive: true });
const results = [];
const consoleErrors = [];

function check(name, ok, detail = '') {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
}

async function login(page, base, user, expectPath = '/dashboard') {
  await page.goto(`${base}/login`, { waitUntil: 'networkidle' });
  await page.locator('#email').fill(user.email);
  await page.locator('#password').fill(user.password);
  await page.getByRole('button', { name: 'ورود', exact: true }).click();
  await page.waitForURL(`**${expectPath}`, { timeout: 20000 });
}

async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  locale: 'fa-IR',
  timezoneId: 'Asia/Tehran',
});

try {
  const page = await context.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`[${page.url()}] ${message.text()}`);
  });
  page.on('pageerror', (error) => consoleErrors.push(`[pageerror] ${error.message}`));

  await page.goto(`${WEB}/login`, { waitUntil: 'networkidle' });
  check('login document is RTL Persian', (await page.locator('html').getAttribute('dir')) === 'rtl');
  check('login page horizontal overflow', (await overflow(page)) <= 1, `${await overflow(page)}px`);
  await page.screenshot({ path: `${OUT}/01-login-fa-light.png`, fullPage: true });

  await login(page, WEB, OWNER);
  check('owner signed in via UI', page.url().endsWith('/dashboard'));
  await page.waitForSelector('text=پروژه‌های اخیر', { timeout: 20000 });
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: `${OUT}/02-dashboard-fa-light.png`, fullPage: true });
  check('dashboard horizontal overflow', (await overflow(page)) <= 1, `${await overflow(page)}px`);
  check(
    'dashboard stats rendered',
    (await page.getByText('پروژه‌ها', { exact: true }).count()) > 0 &&
      (await page.getByText('اعضای تیم', { exact: true }).count()) > 0,
  );

  await page.goto(`${WEB}/projects`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/03-projects-fa-light.png`, fullPage: true });
  check('seeded project visible', (await page.getByText('فروشگاه آنلاین').count()) > 0);

  // Create project through the real UI.
  await page.getByRole('button', { name: 'پروژه جدید' }).click();
  const createDialog = page.getByRole('dialog');
  await createDialog.getByLabel('نام پروژه').fill('پروژه تست مرورگر');
  await createDialog.getByLabel('توضیحات').fill('ایجاد شده در تست رابط کاربری');
  await createDialog.getByRole('button', { name: 'ساخت پروژه' }).click();
  await page.waitForSelector('text=پروژه تست مرورگر', { timeout: 15000 });
  check('project created through UI', true);
  await page.screenshot({ path: `${OUT}/04-projects-created.png`, fullPage: true });

  await page.getByRole('link', { name: /پروژه تست مرورگر/ }).click();
  await page.waitForURL('**/projects/**');
  await page.waitForLoadState('networkidle');
  await page.screenshot({ path: `${OUT}/05-project-detail-fa.png`, fullPage: true });
  check('project detail has production env', (await page.getByText('تولید', { exact: true }).count()) > 0);

  // Add then remove an environment.
  await page.getByRole('button', { name: 'محیط جدید' }).click();
  const envDialog = page.getByRole('dialog');
  await envDialog.getByLabel('نام محیط').fill('Browser Staging');
  await envDialog.getByLabel('نوع محیط').selectOption('STAGING');
  await envDialog.getByRole('button', { name: 'ایجاد' }).click();
  await page.waitForSelector('text=Browser Staging', { timeout: 15000 });
  check('environment created through UI', true);

  const deleteEnv = page.getByRole('button', { name: 'حذف محیط' });
  await deleteEnv.last().click();
  await page.getByRole('dialog').getByRole('button', { name: 'حذف' }).click();
  await page.waitForTimeout(1200);
  await page.reload({ waitUntil: 'networkidle' });
  check('environment removed through UI', (await page.getByText('Browser Staging').count()) === 0);

  // Settings rename and delete project.
  await page.getByRole('link', { name: 'تنظیمات پروژه' }).click();
  await page.waitForURL('**/settings');
  await page.getByLabel('نام پروژه').fill('پروژه تست مرورگر ویرایش‌شده');
  await page.getByRole('button', { name: 'ذخیره تغییرات' }).click();
  await page.waitForSelector('text=تغییرات ذخیره شد.', { timeout: 15000 });
  check('project rename saved', true);
  await page.screenshot({ path: `${OUT}/06-project-settings-fa.png`, fullPage: true });

  await page.getByRole('button', { name: 'حذف پروژه' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'حذف' }).click();
  await page.waitForURL('**/projects', { timeout: 20000 });
  await page.waitForTimeout(800);
  check('project deleted through UI', (await page.getByText('پروژه تست مرورگر ویرایش‌شده').count()) === 0);

  // Team: invite, preview, revoke.
  await page.goto(`${WEB}/team`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/07-team-fa.png`, fullPage: true });
  await page.getByRole('button', { name: 'دعوت عضو' }).click();
  const inviteDialog = page.getByRole('dialog');
  await inviteDialog.getByLabel('ایمیل هم‌تیمی').fill('browser-invite@example.test');
  await inviteDialog.getByRole('button', { name: 'ساخت دعوت‌نامه' }).click();
  await page.waitForSelector('text=لینک دعوت', { timeout: 15000 });
  const inviteUrl = await inviteDialog.locator('bdi').first().innerText();
  check('invitation link generated', inviteUrl.includes('/invitations/'), inviteUrl.slice(0, 60));
  await page.screenshot({ path: `${OUT}/08-team-invite-link.png`, fullPage: true });

  const inviteContext = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'fa-IR' });
  const invitePage = await inviteContext.newPage();
  await invitePage.goto(inviteUrl, { waitUntil: 'networkidle' });
  check(
    'invitation preview visible to anonymous user',
    (await invitePage.getByText('دعوت به فضای کاری').count()) > 0,
  );
  await invitePage.screenshot({ path: `${OUT}/09-invitation-preview.png`, fullPage: true });
  await inviteContext.close();

  await page.getByRole('dialog').getByRole('button', { name: 'بستن' }).last().click();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'لغو دعوت' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'حذف' }).click();
  await page.waitForTimeout(1200);
  check('invitation revoked through UI', (await page.getByText('browser-invite@example.test').count()) === 0);

  // Tokens: create and revoke.
  await page.goto(`${WEB}/tokens`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/10-tokens-fa.png`, fullPage: true });
  await page.getByRole('button', { name: 'توکن جدید' }).first().click();
  const tokenDialog = page.getByRole('dialog');
  await tokenDialog.getByLabel('نام توکن').fill('Browser verify token');
  await tokenDialog.getByRole('button', { name: 'ساخت توکن' }).click();
  await page.waitForSelector('text=توکن شما آماده است', { timeout: 15000 });
  const tokenValue = await page.getByRole('dialog').locator('bdi').first().innerText();
  check('token secret shown once', tokenValue.startsWith('abh_'));
  await page.screenshot({ path: `${OUT}/11-token-secret.png`, fullPage: true });
  await page.getByRole('dialog').getByRole('button', { name: 'بستن' }).last().click();
  await page.waitForTimeout(600);
  await page.getByRole('button', { name: 'لغو توکن' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'حذف' }).click();
  await page.waitForTimeout(1000);
  check('token revoked through UI', (await page.getByText('لغو شده').count()) > 0);

  // Settings: light/dark, locale switch, mobile.
  await page.goto(`${WEB}/settings`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/12-settings-fa-light.png`, fullPage: true });

  const themeBefore = await page.locator('html').getAttribute('data-theme');
  const themeToggle = page.getByRole('button', { name: /تیره|روشن/ }).first();
  await themeToggle.click();
  await page.waitForTimeout(400);
  const themeAfter = await page.locator('html').getAttribute('data-theme');
  check('theme toggle changes theme', themeAfter !== themeBefore, `${themeBefore} -> ${themeAfter}`);
  if (themeAfter !== 'dark') {
    await page.getByRole('button', { name: /تیره|روشن/ }).first().click();
    await page.waitForTimeout(400);
  }
  check('dark theme applied', (await page.locator('html').getAttribute('data-theme')) === 'dark');
  await page.goto(`${WEB}/dashboard`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/13-dashboard-fa-dark.png`, fullPage: true });

  await page.goto(`${WEB}/settings`, { waitUntil: 'networkidle' });
  await page.getByLabel('زبان رابط کاربری').selectOption('en');
  await page.getByRole('button', { name: 'ذخیره تغییرات' }).first().click();
  await page.waitForFunction(() => document.documentElement.lang === 'en', { timeout: 15000 });
  check('English locale switches document to LTR', (await page.locator('html').getAttribute('dir')) === 'ltr');
  await page.goto(`${WEB}/projects`, { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${OUT}/14-projects-en-dark.png`, fullPage: true });

  await page.goto(`${WEB}/settings`, { waitUntil: 'networkidle' });
  await page.getByLabel('Interface language').selectOption('fa');
  await page.getByRole('button', { name: 'Save changes' }).first().click();
  await page.waitForFunction(() => document.documentElement.lang === 'fa', { timeout: 15000 });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${WEB}/dashboard`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  check('mobile dashboard horizontal overflow', (await overflow(page)) <= 1, `${await overflow(page)}px`);
  await page.screenshot({ path: `${OUT}/15-dashboard-mobile-fa.png`, fullPage: true });
  await page.getByRole('banner').getByRole('button').first().click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/16-mobile-nav.png`, fullPage: false });
  await page.keyboard.press('Escape');

  // Admin portal.
  const adminContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'fa-IR' });
  const adminPage = await adminContext.newPage();
  adminPage.on('pageerror', (error) => consoleErrors.push(`[admin pageerror] ${error.message}`));
  await adminPage.goto(`${ADMIN}/login`, { waitUntil: 'networkidle' });
  await adminPage.locator('#email').fill(ADMIN_USER.email);
  await adminPage.locator('#password').fill(ADMIN_USER.password);
  await adminPage.getByRole('button', { name: 'ورود به پنل مدیریت' }).click();
  await adminPage.waitForURL(`${ADMIN}/`, { timeout: 20000 });
  await adminPage.waitForSelector('text=آخرین رویدادهای پلتفرم', { timeout: 20000 });
  await adminPage.waitForLoadState('networkidle');
  check('admin overview rendered', (await adminPage.getByText('مدیریت پلتفرم').count()) > 0);
  await adminPage.screenshot({ path: `${OUT}/17-admin-overview.png`, fullPage: true });
  check('admin overview horizontal overflow', (await overflow(adminPage)) <= 1);

  await adminPage.goto(`${ADMIN}/servers`, { waitUntil: 'networkidle' });
  await adminPage.waitForSelector('text=Local verification server', { timeout: 20000 });
  check(
    'admin server registry shows enrolled agent',
    (await adminPage.getByText('آنلاین', { exact: true }).count()) > 0,
  );
  check(
    'agent probe operation visible',
    (await adminPage.getByText('آزمایش عامل').count()) > 0 &&
      (await adminPage.getByText('موفق').count()) > 0,
  );
  await adminPage.screenshot({ path: `${OUT}/19-admin-servers.png`, fullPage: true });
  await adminPage.getByRole('button', { name: 'اتصال عامل' }).first().click();
  await adminPage.waitForSelector('text=فرمان نصب / اتصال', { timeout: 20000 });
  const installCommand = await adminPage.getByRole('dialog').locator('bdi').first().innerText();
  check('enrollment dialog returns install command', installCommand.includes('abarhost-agent run'));
  await adminPage.screenshot({ path: `${OUT}/20-admin-enrollment.png`, fullPage: true });
  await adminPage.getByRole('dialog').getByRole('button', { name: 'بستن' }).last().click();
  await adminContext.close();

  // Non-admin cannot enter admin portal.
  const deniedContext = await browser.newContext({ viewport: { width: 1200, height: 900 }, locale: 'fa-IR' });
  const deniedPage = await deniedContext.newPage();
  await deniedPage.goto(`${ADMIN}/login`, { waitUntil: 'networkidle' });
  await deniedPage.locator('#email').fill(OWNER.email);
  await deniedPage.locator('#password').fill(OWNER.password);
  await deniedPage.getByRole('button', { name: 'ورود به پنل مدیریت' }).click();
  await deniedPage.waitForSelector('text=این حساب دسترسی مدیر پلتفرم ندارد.', { timeout: 15000 });
  check('non-admin blocked from admin portal', true);
  await deniedPage.screenshot({ path: `${OUT}/18-admin-denied.png`, fullPage: true });
  await deniedContext.close();
} finally {
  await context.close();
  await browser.close();
}

const failed = results.filter((item) => !item.ok);
await writeFile(`${OUT}/summary.json`, JSON.stringify({ results, consoleErrors }, null, 2));
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screenshots: ${OUT}`);
if (consoleErrors.length) {
  console.log('Console errors:');
  for (const error of consoleErrors) console.log(`  ${error}`);
}
process.exit(failed.length > 0 ? 1 : 0);
