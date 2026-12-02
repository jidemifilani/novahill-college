#!/usr/bin/env node
/**
 * Client JavaScript budget check (CLAUDE.md section 8: under 170 KB gzip per
 * route). Loads each route in a real browser against a production server and
 * adds up the gzipped size of every same-origin script it downloads.
 *
 *  - "first load": scripts named in the server's HTML, which must arrive
 *    before the page is interactive. The budget applies to this figure.
 *  - "lazy": chunks fetched afterwards (Motion features, overlays warmed on
 *    idle). Reported so they stay visible, but they do not block anything.
 *
 *   pnpm build && pnpm start -p 3007
 *   node scripts/check-bundle.mjs http://localhost:3007
 *   node scripts/check-bundle.mjs http://localhost:3007 --staff
 *
 * `--staff` signs in as the seeded administrator (SEED_STAFF_PASSWORD) and
 * measures the staff pages instead. Start the server with
 * MFA_ENFORCEMENT=optional, or the sign-in stops at two-factor setup.
 *
 * Exits 1 when any route is over budget. Development servers are refused:
 * their bundles are unminified and meaningless for this check.
 */
import { gzipSync } from 'node:zlib';

import { chromium } from '@playwright/test';

const BUDGET_KB = 170;
const args = process.argv.slice(2);
const base = (args.find((arg) => !arg.startsWith('--')) ?? 'http://localhost:3007').replace(
  /\/$/,
  '',
);
const staff = args.includes('--staff');
const PUBLIC_ROUTES = [
  '/',
  '/about',
  '/academics',
  '/academics/results',
  '/admissions',
  '/admissions/apply',
  '/student-life',
  '/gallery',
  '/gallery/inter-house-sports-2026',
  '/credits',
  '/news',
  '/events',
  '/contact',
  '/portal/login',
  '/staff/login',
  '/parent/login',
  '/results/check',
  '/results/buy',
  '/careers',
  '/careers/mathematics-teacher-sample',
  '/alumni',
  '/safeguarding',
  '/transport',
  '/newsletter',
  '/app',
  '/admissions/yoruba',
];
const STAFF_ROUTES = [
  '/admin',
  '/admin/students',
  '/admin/students/new',
  '/admin/records',
  '/admin/academics',
  '/admin/results',
  '/admin/exam-results',
  '/admin/fees',
  '/admin/settings',
  '/admin/content',
  '/admin/content/home',
  '/admin/content-settings',
  '/admin/pictures',
  '/admin/media',
  '/admin/site-theme',
  '/admin/result-pins',
  '/admin/backups',
  '/admin/whatsapp',
  '/admin/whatsapp/try',
  '/admin/whatsapp/settings',
];
const ROUTES = staff ? STAFF_ROUTES : PUBLIC_ROUTES;

// <script ... src="..."> tags in the HTML, except legacy nomodule bundles
// (React writes the attribute as noModule, hence the i flag).
const SCRIPT_TAG = /<script(?![^>]*\snomodule)[^>]*\ssrc="([^"]+)"/gi;

const browser = await chromium.launch();
let failed = false;

/** Signs in once; every staff route then starts from that session's cookies. */
const staffSession = async () => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${base}/staff/login`);
  await page.getByLabel('Email').fill('admin@novahill.example');
  await page
    .getByLabel('Password', { exact: true })
    .fill(process.env.SEED_STAFF_PASSWORD ?? 'Novahill!Dev2026');
  await page.getByRole('button', { name: /Sign in/ }).click();
  await page.waitForURL(/\/admin(?!\/no-access)/, { timeout: 15_000 });
  const state = await context.storageState();
  await context.close();
  return state;
};

try {
  const storageState = staff ? await staffSession() : undefined;
  const rows = [];
  for (const route of ROUTES) {
    const context = await browser.newContext(storageState ? { storageState } : {});
    const page = await context.newPage();
    const sizes = new Map();
    page.on('response', async (response) => {
      const url = response.url();
      if (!url.startsWith(base) || response.request().resourceType() !== 'script') return;
      try {
        sizes.set(url, gzipSync(await response.body()).length);
      } catch {
        // Redirects and aborted requests have no body.
      }
    });
    const response = await page.goto(base + route, { waitUntil: 'networkidle' });
    const html = (await response?.text()) ?? '';
    const initial = new Set(
      [...html.matchAll(SCRIPT_TAG)].map((match) =>
        new URL((match[1] ?? '').replaceAll('&amp;', '&'), base).toString(),
      ),
    );
    if ([...sizes.keys()].some((url) => /hmr-client|react-refresh|_dev_/.test(url))) {
      throw new Error('This is a development server. Build and start the app first.');
    }
    // Lazy chunks (Motion features, overlays warmed on idle) arrive after load.
    await page.waitForTimeout(1500);
    let first = 0;
    let lazy = 0;
    for (const [url, size] of sizes) {
      if (initial.has(url)) first += size;
      else lazy += size;
    }
    first /= 1024;
    lazy /= 1024;
    const over = first > BUDGET_KB;
    failed ||= over;
    rows.push({
      route,
      status: response?.status() ?? 0,
      'first load KB': Number(first.toFixed(1)),
      'lazy KB': Number(lazy.toFixed(1)),
      budget: over ? `OVER by ${(first - BUDGET_KB).toFixed(1)} KB` : 'ok',
    });
    await context.close();
  }
  console.table(rows);
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
