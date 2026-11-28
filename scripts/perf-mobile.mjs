#!/usr/bin/env node
/**
 * Mobile performance check (CLAUDE.md section 8; recommendation 19).
 * Loads each page as a mid-range Android phone on 4G would: 390 px wide,
 * CPU slowed 4x, about 9 Mbit/s down with 120 ms latency. Measures the
 * Largest Contentful Paint, Cumulative Layout Shift, First Contentful Paint
 * and Total Blocking Time with the browser's own performance APIs.
 *
 *   pnpm build && pnpm start -p 3007
 *   node scripts/perf-mobile.mjs http://localhost:3007
 *
 * Budgets: LCP under 2.0 s and CLS under 0.05. Each page is loaded twice
 * and the second (warm server, cold browser cache) run is reported, so a
 * first server render does not count against the page. INP needs real
 * interactions and is not measured here.
 */
import { chromium } from '@playwright/test';

const base = (process.argv[2] ?? 'http://localhost:3007').replace(/\/$/, '');
// ROUTES=academics,student-life limits the run (slashes optional, for Git Bash).
const only = process.env.ROUTES?.split(',').map((route) => {
  // Git Bash turns "/academics" into "C:/Program Files/Git/academics".
  const clean = route.trim().replace(/^[A-Za-z]:\/Program Files\/Git/, '');
  return clean.startsWith('/') ? clean : `/${clean}`;
});
const ALL_ROUTES = [
  '/',
  '/admissions',
  '/news',
  '/academics',
  '/student-life',
  '/gallery',
  '/results/check',
  '/careers',
  '/transport',
  '/admissions/yoruba',
];
const ROUTES = only ?? ALL_ROUTES;
const LCP_BUDGET = 2000;
const CLS_BUDGET = 0.05;

const measure = async (browser, route) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (Linux; Android 13; SM-A346E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36',
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency: 120,
    downloadThroughput: (9 * 1024 * 1024) / 8,
    uploadThroughput: (1.5 * 1024 * 1024) / 8,
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(() => {
    window.__perf = { lcp: 0, cls: 0, longTasks: [] };
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__perf.lcp = entry.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries())
        if (!entry.hadRecentInput) window.__perf.cls += entry.value;
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__perf.longTasks.push(entry);
    }).observe({ type: 'longtask', buffered: true });
  });
  await page.goto(`${base}${route}`, { waitUntil: 'load', timeout: 120_000 });
  await page.waitForTimeout(2500);
  const result = await page.evaluate(() => {
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    const tbt = window.__perf.longTasks
      .filter((task) => task.startTime > fcp)
      .reduce((sum, task) => sum + Math.max(0, task.duration - 50), 0);
    return { lcp: window.__perf.lcp, cls: window.__perf.cls, fcp, tbt };
  });
  await context.close();
  return result;
};

const browser = await chromium.launch();
let failed = false;
try {
  console.log(`Mobile (4x CPU, 4G) against ${base}\n`);
  console.log(
    'route'.padEnd(22),
    'LCP ms'.padStart(8),
    'CLS'.padStart(7),
    'FCP ms'.padStart(8),
    'TBT ms'.padStart(8),
  );
  for (const route of ROUTES) {
    await measure(browser, route);
    const row = await measure(browser, route);
    const bad = row.lcp > LCP_BUDGET || row.cls > CLS_BUDGET;
    if (bad) failed = true;
    console.log(
      route.padEnd(22),
      String(Math.round(row.lcp)).padStart(8),
      row.cls.toFixed(3).padStart(7),
      String(Math.round(row.fcp)).padStart(8),
      String(Math.round(row.tbt)).padStart(8),
      bad ? '  OVER BUDGET' : '',
    );
  }
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
