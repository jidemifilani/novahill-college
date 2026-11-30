import { expect, test } from '@playwright/test';

import { expectThisSchool, uniqueName } from './helpers';

test.describe('online admissions', () => {
  test.beforeEach(async ({ page }) => {
    await expectThisSchool(page);
  });

  test('a parent applies and tracks the application (happy path)', async ({ page }) => {
    const firstName = uniqueName('Temi');
    // Let fonts and the entrance settle first. While the button is still moving,
    // Playwright retries with forced scrolling, and on the home page any scroll
    // pins the photo and slides the next section over it (the scroll story).
    await page.waitForLoadState('networkidle');
    const apply = page.getByRole('link', { name: 'Apply for admission' }).first();
    await expect(apply).toBeInViewport();
    await apply.click();
    await expect(page.getByRole('heading', { level: 1, name: 'Apply for a place' })).toBeVisible();

    await page.getByLabel('Class applying for').selectOption('JSS1');
    await page.getByLabel('First name').fill(firstName);
    await page.getByLabel('Surname').fill('Adébáyọ̀');
    await page.getByLabel('Sex').selectOption('FEMALE');
    await page.getByLabel('Date of birth').fill(`${new Date().getUTCFullYear() - 11}-02-10`);
    await page.getByLabel('Current or last school').fill('Grace Children School');
    await page.getByLabel('Full name').fill('Mr. Kunle Adebayo');
    await page.getByLabel('Relationship').selectOption('Father');
    await page.getByLabel('Email address').fill(`${firstName.toLowerCase()}@example.com`);
    await page.getByLabel('Phone number').fill('0803 123 4567');
    await page.getByLabel('Home address').fill('7 Admiralty Way, Lekki, Lagos');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Submit application' }).click();

    await expect(page.getByRole('heading', { name: 'Application received' })).toBeVisible({
      timeout: 30_000,
    });
    const reference = (await page.getByTestId('application-reference').textContent())?.trim() ?? '';
    expect(reference).toMatch(/^NHC-\d{2}-\d{5}$/);

    await page.getByRole('link', { name: 'Track this application' }).click();
    await expect(page.getByLabel('Application reference')).toHaveValue(reference);
    await page
      .getByLabel('Parent or guardian email')
      .fill(`${firstName.toLowerCase()}@example.com`);
    await page.getByRole('button', { name: 'Check status' }).click();
    await expect(page.getByRole('heading', { name: 'Submitted' })).toBeVisible();
  });

  test('an incomplete form is not sent and every problem is listed (failure path)', async ({
    page,
  }) => {
    await page.goto('/admissions/apply');
    let posted = false;
    page.on('request', (request) => {
      if (request.url().includes('/api/public/applications')) posted = true;
    });
    await page.getByRole('button', { name: 'Submit application' }).click();

    const summary = page
      .getByRole('alert')
      .filter({ hasText: 'Please check the highlighted fields' });
    await expect(summary).toBeVisible();
    await expect(summary).toBeFocused();
    await expect(page.getByLabel('First name')).toHaveAttribute('aria-invalid', 'true');
    await expect(
      summary.getByRole('link', { name: /confirm that the details are correct/i }),
    ).toBeVisible();
    expect(posted).toBe(false);
  });
});
