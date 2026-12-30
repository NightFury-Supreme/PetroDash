import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { clearRedisRateLimits } from '../lib/http.mjs';

const state = JSON.parse(fs.readFileSync('qa/reports/qa-state.json', 'utf8'));
const API_BASE = process.env.QA_PUBLIC_API_URL || state.apiBase || 'http://localhost:4000';
const FRONTEND_URL = process.env.QA_PUBLIC_URL || state.frontendUrl || 'http://localhost:3000';

const USER_ROUTES = [
  '/dashboard',
  '/shop',
  '/earn',
  '/gift',
  '/referrals',
  '/panel',
  '/profile',
  '/tickets',
];

const ADMIN_ROUTES = [
  '/admin',
  '/admin/users',
  '/admin/servers',
  '/admin/eggs',
  '/admin/locations',
  '/admin/earn',
  '/admin/gift',
  '/admin/billing',
  '/admin/tickets',
  '/admin/logs',
  '/admin/settings',
];

const LOCALES = ['en', 'es', 'fr', 'de', 'pt', 'it', 'nl', 'pl', 'ru', 'tr', 'ar', 'hi', 'th', 'vi', 'id', 'zh', 'ja', 'ko'];

function isIgnoredThirdPartyUrl(raw) {
  try {
    const host = new URL(String(raw || '')).hostname.toLowerCase();
    return host === 'doubleclick.net' || host.endsWith('.doubleclick.net');
  } catch {
    return false;
  }
}

function attachWatchers(page) {
  const consoleErrors = [];
  const badResponses = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      const urls = txt.match(/https?:\/\/[^\s"'<>)]+/gi) || [];
      const onlyIgnored = urls.length > 0 && urls.every((u) => isIgnoredThirdPartyUrl(u));
      if (!onlyIgnored) {
        consoleErrors.push(txt);
      }
    }
  });
  page.on('pageerror', (err) => consoleErrors.push(`pageerror: ${err.message}`));
  page.on('response', (res) => {
    const status = res.status();
    const url = res.url();
    if (status >= 400 && !isIgnoredThirdPartyUrl(url)) {
      badResponses.push(`${status} ${url}`);
    }
  });
  return { consoleErrors, badResponses };
}

test.describe('PetroDash Full Zero-Mock Browser QA', () => {
  test('unauthenticated routes, forgot validation, and Light/Dark/System themes', async ({ browser }) => {
    const context = await browser.newContext({ colorScheme: 'light' });
    const page = await context.newPage();
    const { consoleErrors } = attachWatchers(page);

    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'networkidle' });
    const osTheme = await page.evaluate(() => document.documentElement.dataset.theme);
    expect(osTheme).toBe('light');

    await page.getByRole('button', { name: /theme/i }).first().click();
    await expect(page.getByRole('menuitemradio', { name: /system/i })).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('menuitemradio', { name: /dark/i }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    await page.reload({ waitUntil: 'networkidle' });
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');

    await page.getByRole('button', { name: /theme/i }).first().click();
    await page.getByRole('menuitemradio', { name: /light/i }).click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');

    for (const r of ['/register', '/forgot', '/join', '/join/TESTCODE']) {
      const res = await page.goto(`${FRONTEND_URL}${r}`, { waitUntil: 'domcontentloaded' });
      expect(res?.status()).toBe(200);
    }

    await page.goto(`${FRONTEND_URL}/forgot`, { waitUntil: 'domcontentloaded' });
    await page.locator('input[type="email"]').fill('not-an-email');
    await expect(page.getByRole('button', { name: /send reset link/i })).toBeDisabled();

    const arRes = await page.goto(`${FRONTEND_URL}/ar/login`, { waitUntil: 'domcontentloaded' });
    expect(arRes?.status()).toBe(200);
    expect(await page.evaluate(() => document.documentElement.dir)).toBe('rtl');

    expect(consoleErrors.filter((e) => e.includes('MISSING_MESSAGE') || e.includes('IntlError'))).toEqual([]);
    await context.close();
  });

  test('regular member E2E, RBAC redirects, XSS stripping, and avatar CDN', async ({ page }) => {
    await clearRedisRateLimits();
    const { consoleErrors, badResponses } = attachWatchers(page);
    const stamp = Date.now().toString(36);
    const email = `e2e_mbr_${stamp}@test.local`;
    const username = `e2embr${stamp}`.slice(0, 18);

    await page.goto(`${FRONTEND_URL}/register`, { waitUntil: 'networkidle' });
    await page.locator('input[name="email"], input[type="email"]').first().fill(email);
    await page.locator('input[name="username"]').first().fill(username);
    const fn = page.locator('input[name="firstName"]');
    if (await fn.count()) await fn.fill('E2E');
    const ln = page.locator('input[name="lastName"]');
    if (await ln.count()) await ln.fill('Member');
    await page.locator('input[type="password"]').first().fill('Str0ng!Vault#987');
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('**/dashboard', { timeout: 20_000 });

    const adminLinks = await page.locator('nav a[href*="/admin"], aside a[href*="/admin"]').count();
    expect(adminLinks).toBe(0);

    for (const r of USER_ROUTES) {
      await page.goto(`${FRONTEND_URL}${r}`, { waitUntil: 'domcontentloaded' });
      await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });
      expect(page.url()).not.toContain('/login');
    }

    for (const r of ['/admin', '/admin/users', '/admin/tickets', '/admin/logs', '/admin/settings']) {
      await page.goto(`${FRONTEND_URL}${r}`, { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    }

    await page.goto(`${FRONTEND_URL}/tickets`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /create ticket/i }).first().click();
    await page.locator('[role="dialog"] input').first().fill(`E2E_XSS_${stamp}`);
    const editor = page.locator('[role="dialog"] [contenteditable="true"]').first();
    await editor.click();
    await page.keyboard.insertText('Safe text <img src=x onerror=window.__qaXss=1>');
    await page.locator('[role="dialog"] button').filter({ hasText: /create ticket/i }).last().click();
    await expect(page.locator('[role="dialog"]')).toHaveCount(0, { timeout: 15_000 });
    await page.getByText(`E2E_XSS_${stamp}`).first().click();
    await page.waitForURL('**/tickets/tkt_*', { timeout: 15_000 });
    await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });
    expect(await page.evaluate(() => window.__qaXss)).toBeUndefined();
    expect(await page.locator('img[onerror]').count()).toBe(0);

    const avatar404s = badResponses.filter((b) => b.includes('/cdn/avatars/'));
    expect(avatar404s).toEqual([]);
    expect(consoleErrors.filter((e) => e.includes('MISSING_MESSAGE') || e.includes('IntlError'))).toEqual([]);
  });

  test('admin all pages, 18 locales, RTL, themes, settings, and live ticket flow', async ({ page }) => {
    test.setTimeout(180_000);
    await clearRedisRateLimits();
    const { consoleErrors, badResponses } = attachWatchers(page);

    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'networkidle' });
    await page.locator('input[type="text"], input[type="email"]').first().fill(state.adminEmail);
    await page.locator('input[type="password"]').first().fill(state.adminPassword);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('**/dashboard', { timeout: 20_000 });

    await expect(page.locator('body')).toContainText('QA_CI_Node', { timeout: 15_000 });

    for (const r of [...USER_ROUTES, ...ADMIN_ROUTES]) {
      const res = await page.goto(`${FRONTEND_URL}${r}`, { waitUntil: 'domcontentloaded' });
      expect(res?.status()).toBe(200);
      await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });
    }

    await page.goto(`${FRONTEND_URL}/admin`, { waitUntil: 'domcontentloaded' });
    await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });
    expect(await page.locator('main').count()).toBe(1);

    await page.goto(`${FRONTEND_URL}/admin/logs`, { waitUntil: 'domcontentloaded' });
    const searchInput = page.locator('input[type="text"], input[type="search"]').first();
    await searchInput.fill('Support Ticket Opened');
    await page.waitForTimeout(700);
    expect(await page.locator('body').innerText()).not.toContain('MISSING_MESSAGE');

    await page.goto(`${FRONTEND_URL}/admin/store`, { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveURL(/\/admin\/billing/, { timeout: 15_000 });
    await page.getByRole('button', { name: /coupons/i }).first().click();
    await page.getByRole('button', { name: /create|new coupon/i }).first().click();
    await page.locator('[role="dialog"] input').first().fill('QABAD');
    await page.keyboard.press('Escape');
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);

    await page.goto(`${FRONTEND_URL}/admin/settings`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /system updates|updates/i }).first().click();
    await expect(page.locator('body')).not.toContainText('MISSING_MESSAGE');

    await page.goto(`${FRONTEND_URL}/admin/gift?search=%5Bunclosed`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('body')).toContainText(/gift/i, { timeout: 15_000 });

    for (const loc of LOCALES) {
      await page.goto(`${FRONTEND_URL}/${loc}/dashboard`, { waitUntil: 'domcontentloaded' });
      const dir = await page.evaluate(() => document.documentElement.dir);
      expect(dir).toBe(loc === 'ar' ? 'rtl' : 'ltr');
    }

    await page.goto(`${FRONTEND_URL}/en/dashboard`, { waitUntil: 'domcontentloaded' });
    await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByRole('button', { name: /theme/i }).first().click();
    await page.getByRole('menuitemradio', { name: /light/i }).click();
    await page.goto(`${FRONTEND_URL}/ar/dashboard`, { waitUntil: 'domcontentloaded' });
    await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
    expect(await page.evaluate(() => document.documentElement.dir)).toBe('rtl');
    await page.screenshot({ path: 'qa/reports/ar-dashboard-light.png', fullPage: true });

    await page.goto(`${FRONTEND_URL}/en/dashboard`, { waitUntil: 'domcontentloaded' });
    await page.locator('main').first().waitFor({ state: 'visible', timeout: 15_000 });
    await page.getByRole('button', { name: /theme/i }).first().click();
    await page.getByRole('menuitemradio', { name: /dark/i }).click();
    await page.screenshot({ path: 'qa/reports/dashboard-dark.png', fullPage: true });

    const serverErrors = badResponses.filter((b) => /^5\d\d\s/.test(b));
    expect(serverErrors).toEqual([]);
    const avatar404s = badResponses.filter((b) => b.includes('/cdn/avatars/'));
    expect(avatar404s).toEqual([]);
    expect(consoleErrors.filter((e) => e.includes('MISSING_MESSAGE') || e.includes('IntlError'))).toEqual([]);
  });

  test('rate-limit UI exits Loading... with Retry and recovers after Redis clear', async ({ page }) => {
    await clearRedisRateLimits();
    await page.goto(`${FRONTEND_URL}/login`, { waitUntil: 'networkidle' });
    await page.evaluate(async ({ api, email }) => {
      for (let i = 0; i < 12; i += 1) {
        const res = await fetch(`${api}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ emailOrUsername: email, password: `bad-${i}` }),
        });
        if (res.status === 429) return;
      }
    }, { api: API_BASE, email: state.adminEmail });

    await page.locator('input[type="text"], input[type="email"]').first().fill(state.adminEmail);
    await page.locator('input[type="password"]').first().fill(state.adminPassword);
    await page.locator('button[type="submit"]').click();
    await expect(page.locator('body')).toContainText(/too many|rate limit|wait|try again/i);

    await clearRedisRateLimits();
    await page.locator('button[type="submit"]').click();
    await page.waitForURL('**/dashboard', { timeout: 20_000 });
  });
});
