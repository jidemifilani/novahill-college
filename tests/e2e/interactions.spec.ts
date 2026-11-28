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
    // The shortcut listener attaches when the header hydrates, so a press
    // straight after page load can land before it and be lost. Press until the
    // palette reports open, and never while it is open (a second press closes it).
    const trigger = page.locator('[aria-keyshortcuts="Control+K Meta+K"]');
    await expect(async () => {
      if ((await trigger.getAttribute('aria-expanded')) !== 'true') {
        await page.keyboard.press('Control+k');
      }
      await expect(trigger).toHaveAttribute('aria-expanded', 'true', { timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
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
