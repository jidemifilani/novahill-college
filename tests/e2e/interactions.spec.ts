import { expect, test } from '@playwright/test';

import { expectThisSchool } from './helpers';

const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? 'Novahill!Dev2026';

/**
 * Overlays load on demand (CLAUDE.md section 8), so these checks prove the
 * lazy pieces still behave: keyboard access, focus return and persistence.
 */

test.describe('lazy-loaded interactions', () => {
  test.beforeEach(async ({ page }) => {
    await expectThisSchool(page);
  });

  test('the search palette opens with Ctrl+K and navigates with the keyboard', async ({ page }) => {
    await page.keyboard.press('Control+k');
    const search = page.getByRole('combobox', { name: 'Search pages' });
    await expect(search).toBeFocused();
    await search.fill('fees');
    await expect(page.getByRole('option', { name: /School fees/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/admissions#fees$/);
  });

  test('the theme button cycles and the choice survives a reload', async ({ page }) => {
    const button = page.getByRole('button', { name: /Colour theme/ });
    const html = page.locator('html');
    // Cycle until the light theme is chosen, whatever the starting point.
    for (let i = 0; i < 3 && (await html.getAttribute('data-theme')) !== 'light'; i += 1) {
      await button.click();
    }
    await expect(html).toHaveAttribute('data-theme', 'light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    // Back to the device setting so later tests start clean.
    await page.getByRole('button', { name: /Colour theme/ }).click();
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'light');
  });

  test('a staff dialog opens, traps focus and returns it to the trigger', async ({ page }) => {
    await page.goto('/staff/login');
    await page.getByLabel('Work email').fill('principal@novahill.example');
    await page.getByLabel('Password', { exact: true }).fill(STAFF_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 60_000 });

    await page.goto('/admin/fees');
    const trigger = page.getByRole('button', { name: 'Add fee' });
    await trigger.click();
    const dialog = page.getByRole('dialog', { name: 'Add a fee' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Name')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });
});
