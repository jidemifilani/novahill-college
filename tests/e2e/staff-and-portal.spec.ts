import { expect, test } from '@playwright/test';

import { expectThisSchool, submitApplicationViaApi, uniqueName } from './helpers';

const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? 'Novahill!Dev2026';
const STUDENT_PASSWORD = process.env.SEED_STUDENT_PASSWORD ?? 'Student!2026';

test.describe('staff area', () => {
  test.beforeEach(async ({ page }) => {
    await expectThisSchool(page);
  });

  test('wrong details get one generic message (failure path)', async ({ page }) => {
    await page.goto('/staff/login');
    await page.getByLabel('Work email').fill(`${uniqueName('nobody')}@novahill.example`);
    await page.getByLabel('Password', { exact: true }).fill('not-the-password-1');
    await page.getByRole('button', { name: 'Sign in' }).click();
    // A failed sign-in deliberately spends a full bcrypt comparison (timing parity
    // with real accounts), so allow for slow CI machines.
    await expect(
      page.getByRole('alert').filter({ hasText: 'Could not sign you in' }),
    ).toContainText('Those sign-in details do not match our records', { timeout: 30_000 });
    await expect(page).toHaveURL(/\/staff\/login/);
  });

  test('an admissions officer moves a new application into review (happy path)', async ({
    page,
    request,
    baseURL,
  }) => {
    const firstName = uniqueName('Emeka');
    const reference = await submitApplicationViaApi(request, baseURL ?? '', firstName);

    await page.goto('/staff/login');
    await page.getByLabel('Work email').fill('admissions@novahill.example');
    await page.getByLabel('Password', { exact: true }).fill(STAFF_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 60_000 });

    // Teachers' areas are not offered to the admissions officer.
    await expect(
      page.getByRole('navigation', { name: 'Staff area' }).getByRole('link', { name: 'Roles' }),
    ).toHaveCount(0);

    await page.goto(`/admin/admissions?q=${reference}`);
    await page.getByRole('link', { name: reference }).click();
    await expect(
      page.getByRole('heading', { level: 1, name: `${firstName} Okafor` }),
    ).toBeVisible();

    await page.getByLabel('Move to').selectOption('UNDER_REVIEW');
    await page.getByLabel('Note for the file').fill('Reports received by email.');
    await page.getByRole('button', { name: 'Update status' }).click();
    await expect(page.getByText('Moved to “Under review”')).toBeVisible();
    await expect(page.getByRole('main').getByText('Under review').first()).toBeVisible();
  });
});

test.describe('student portal', () => {
  test('a student signs in and opens a published report card', async ({ page }) => {
    await expectThisSchool(page);
    await page.goto('/portal');
    await expect(page).toHaveURL(/\/portal\/login/);
    await page.getByLabel('Admission number').fill('NHC/2026/0001');
    await page.getByLabel('Password', { exact: true }).fill(STUDENT_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('heading', { name: 'Report cards' })).toBeVisible({
      timeout: 60_000,
    });

    await page
      .getByRole('link', { name: /Open report/ })
      .first()
      .click();
    await expect(page.getByText('Report card', { exact: true })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Grade' })).toBeVisible();
    await expect(page.getByRole('rowheader', { name: 'Mathematics' })).toBeVisible();
  });
});
