import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

import { expectThisSchool } from './helpers';

const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? 'Novahill!Dev2026';

/**
 * Automated accessibility checks (CLAUDE.md section 8: Lighthouse a11y 100;
 * recommendation 20). axe-core runs the WCAG 2.1 A and AA rules on every
 * main page, in the light and dark themes. Automated checks catch roughly a
 * third of real problems; keyboard and screen reader checks still matter.
 */

const PUBLIC_PAGES = [
  '/',
  '/about',
  '/academics',
  '/admissions',
  '/admissions/apply',
  '/admissions/yoruba',
  '/student-life',
  '/gallery',
  '/news',
  '/events',
  '/contact',
  '/results/check',
  '/results/buy',
  '/careers',
  '/alumni',
  '/safeguarding',
  '/transport',
  '/newsletter',
  '/app',
  '/app/staff',
  '/staff/login',
  '/portal/login',
  '/parent/login',
];

const STAFF_PAGES = [
  '/admin',
  '/admin/students',
  '/admin/results',
  '/admin/records',
  '/admin/result-pins',
  '/admin/backups',
  '/admin/careers',
  '/admin/safeguarding',
  '/admin/pickup',
  '/admin/newsletter',
  '/admin/whatsapp',
  '/admin/whatsapp/try',
  '/admin/whatsapp/settings',
  '/admin/privacy',
  '/admin/site-theme',
  '/admin/content-settings',
  '/admin/pictures',
  '/admin/content',
  '/admin/media',
];

/**
 * Lazy parts (the dashboard chart) arrive after the page settles. Audit them
 * too: a scan that runs before they render passes or fails by chance.
 */
const settle = async (page: Page) => {
  await expect(page.locator('[role="status"][aria-label^="Loading"]')).toHaveCount(0, {
    timeout: 15_000,
  });
};

const audit = async (page: Page) => {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    // Next's development overlay button is not part of the site.
    .exclude('nextjs-portal')
    .analyze();
  return results.violations.map(
    (violation) =>
      `${violation.id} (${violation.impact}): ${violation.help} -> ${violation.nodes
        .slice(0, 3)
        .map((node) => node.target.join(' '))
        .join(' | ')}`,
  );
};

test.describe('accessibility', () => {
  for (const theme of ['light', 'dark'] as const) {
    test(`public pages pass axe in the ${theme} theme`, async ({ page }) => {
      test.setTimeout(240_000);
      await expectThisSchool(page);
      await page.context().addCookies([{ name: 'nhc-theme', value: theme, url: page.url() }]);
      const failures: string[] = [];
      for (const path of PUBLIC_PAGES) {
        await page.goto(path, { waitUntil: 'networkidle' });
        // Let scroll reveals settle so text is fully visible for the contrast checks.
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await page.waitForTimeout(400);
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle(page);
        for (const violation of await audit(page)) failures.push(`${path}: ${violation}`);
      }
      expect(failures, failures.join('\n')).toEqual([]);
    });
  }

  test('staff pages pass axe', async ({ page }) => {
    test.setTimeout(240_000);
    await expectThisSchool(page);
    await page.goto('/staff/login');
    await page.getByLabel('Email').fill('admin@novahill.example');
    await page.getByLabel('Password', { exact: true }).fill(STAFF_PASSWORD);
    await page.getByRole('button', { name: /Sign in/ }).click();
    await page.waitForURL(/\/admin/);
    const failures: string[] = [];
    for (const path of STAFF_PAGES) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await settle(page);
      for (const violation of await audit(page)) failures.push(`${path}: ${violation}`);
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });
});
