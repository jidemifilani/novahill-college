import { expect, test } from '@playwright/test';

import { expectThisSchool } from './helpers';

/**
 * Pop-out panels (intercepted routes): a story opened from a list appears
 * over the list, keeps a real URL, closes with Escape or Back, and a reload
 * of that URL shows the full page.
 */

test.describe('pop-out panels', () => {
  test.beforeEach(async ({ page }) => {
    await expectThisSchool(page);
  });

  test('a news story opens over the list and closes with Escape and Back', async ({ page }) => {
    await page.goto('/news');
    const listHeading = await page.getByRole('heading', { level: 1 }).innerText();
    const story = page.locator('main a[href^="/news/"]').first();
    const href = (await story.getAttribute('href')) ?? '';
    await story.click();

    const panel = page.getByRole('dialog');
    await expect(panel).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    // The list is still underneath (hidden from assistive technology while the
    // panel is open), and focus moved into the panel.
    await expect(page.locator('main h1')).toHaveText(listHeading);
    await expect(page.locator('main')).toHaveAttribute('aria-hidden', 'true');
    await expect
      .poll(() => page.evaluate(() => Boolean(document.activeElement?.closest('[role="dialog"]'))))
      .toBe(true);

    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(page).toHaveURL(/\/news$/);

    await story.click();
    await expect(panel).toBeVisible();
    await page.goBack();
    await expect(panel).toBeHidden();

    // The same address, loaded directly, is the full article.
    await page.goto(href);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'All news' })).toBeVisible();
  });

  test('"Open as a full page" leaves the panel for the real page', async ({ page }) => {
    await page.goto('/news');
    await page.locator('main a[href^="/news/"]').first().click();
    const panel = page.getByRole('dialog');
    await expect(panel).toBeVisible();
    await panel.getByRole('link', { name: 'Open as a full page' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'All news' })).toBeVisible();
  });
});
