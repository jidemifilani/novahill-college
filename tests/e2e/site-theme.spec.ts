import 'dotenv/config';

import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Browser, type Page } from '@playwright/test';
import pg from 'pg';
import sharp from 'sharp';

import { expectThisSchool, uniqueName } from './helpers';

/**
 * Website -> Site theme, Content settings and Site pictures, from the click to
 * what a visitor sees. These change what every page looks like, so whatever
 * was saved before the run is put back after every test, pass or fail. That
 * needs the database, so they only run against a local server.
 */

const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? 'Novahill!Dev2026';
const KEYS = ['site.theme', 'site.content', 'content.careers'];

const withDatabase = async <T>(work: (client: pg.Client) => Promise<T>): Promise<T> => {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
};

/** Dates as text, so they go back exactly as they were. */
const COLUMNS = 'id, key, value, "updatedById", "createdAt"::text, "updatedAt"::text';
type Row = {
  id: string;
  key: string;
  value: unknown;
  updatedById: string | null;
  createdAt: string;
  updatedAt: string;
};
let saved: Row[] = [];

const restore = () =>
  withDatabase(async (client) => {
    await client.query('BEGIN');
    await client.query('DELETE FROM settings WHERE key = ANY($1)', [KEYS]);
    for (const row of saved) {
      await client.query(
        `INSERT INTO settings (id, key, value, "updatedById", "createdAt", "updatedAt")
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [row.id, row.key, JSON.stringify(row.value), row.updatedById, row.createdAt, row.updatedAt],
      );
    }
    await client.query('COMMIT');
  });

const signIn = async (page: Page, email: string) => {
  await page.goto('/staff/login');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(STAFF_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 60_000 });
};

/** A visitor with no session and no choices of their own. */
const asVisitor = async <T>(
  browser: Browser,
  baseURL: string | undefined,
  work: (page: Page) => Promise<T>,
  colorScheme: 'light' | 'dark' = 'light',
): Promise<T> => {
  const context = await browser.newContext({
    baseURL: baseURL ?? '',
    colorScheme,
    reducedMotion: 'reduce',
  });
  try {
    return await work(await context.newPage());
  } finally {
    await context.close();
  }
};

const token = (page: Page, name: string) =>
  page.evaluate(
    (property) => getComputedStyle(document.documentElement).getPropertyValue(property).trim(),
    name,
  );

const put = (page: Page, path: string, data: unknown) =>
  page.evaluate(
    async ([url, body]) => {
      const csrf = document.cookie.match(/ecom_csrf=([^;]+)/)?.[1] ?? '';
      const response = await fetch(url as string, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'x-csrf-token': decodeURIComponent(csrf) },
        body: JSON.stringify(body),
      });
      return response.status;
    },
    [path, data] as const,
  );

const ORIGINAL_THEME = {
  preset: 'campus-bright',
  brandHue: 150,
  accentHue: 95,
  strength: 'standard',
  corners: 'round',
  font: 'modern',
  mode: 'device',
  visitorsCanSwitch: true,
  motion: 'full',
  logo: '',
};

const local = new URL(
  process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3100}`,
).hostname.match(/^(localhost|127\.0\.0\.1)$/);

test.describe('site theme and content settings', () => {
  test.skip(!local || !process.env.DATABASE_URL, 'Needs a local server and its database.');

  test.beforeAll(async () => {
    saved = await withDatabase(
      async (client) =>
        (await client.query<Row>(`SELECT ${COLUMNS} FROM settings WHERE key = ANY($1)`, [KEYS]))
          .rows,
    );
  });
  test.beforeEach(async ({ page }) => {
    await expectThisSchool(page);
    // Start from the original look and settings whatever is saved here.
    await withDatabase((client) =>
      client.query('DELETE FROM settings WHERE key = ANY($1)', [KEYS]),
    );
  });
  test.afterEach(restore);

  test('a theme changes nothing until it is saved, then the whole site follows', async ({
    page,
    browser,
    baseURL,
  }) => {
    await signIn(page, 'comms@novahill.example');
    await page.goto('/admin/site-theme');
    // The highlight, because the main colour drifts a little with the time of day.
    const before = await token(page, '--color-sun');

    await page.getByRole('radio', { name: 'Royal Navy' }).check();
    await page.getByRole('radio', { name: 'Square' }).check();
    await page.getByRole('radio', { name: 'Classic' }).check();
    await expect(page.getByText('Unsaved changes')).toBeVisible();
    const preview = page.getByRole('img', { name: 'Preview of the website in light mode' });
    expect(
      await preview.evaluate((element) =>
        getComputedStyle(element).getPropertyValue('--color-sun').trim(),
      ),
    ).not.toBe(before);
    expect(await token(page, '--color-sun')).toBe(before);
    await asVisitor(browser, baseURL, async (visitor) => {
      await visitor.goto('/about');
      expect(await token(visitor, '--color-sun')).toBe(before);
    });

    await page.getByRole('button', { name: 'Save theme' }).click();
    await expect(page.getByText('Theme saved', { exact: true })).toBeVisible();
    await expect(page.getByText('All changes saved')).toBeVisible();

    const look = (scheme: 'light' | 'dark') =>
      asVisitor(
        browser,
        baseURL,
        async (visitor) => {
          await visitor.goto('/about');
          return {
            sun: await token(visitor, '--color-sun'),
            canvas: await token(visitor, '--color-canvas'),
            radius: await token(visitor, '--radius-lg'),
            heading: await visitor
              .getByRole('heading', { level: 1 })
              .evaluate((element) => getComputedStyle(element).fontFamily),
            icon: await visitor.locator('link[rel="icon"]').first().getAttribute('href'),
          };
        },
        scheme,
      );
    const light = await look('light');
    const dark = await look('dark');
    expect(light.sun).not.toBe(before);
    expect(dark.canvas).not.toBe(light.canvas);
    expect(light.radius).toBe('0.25rem');
    expect(light.heading).toMatch(/serif/i);
    const icon = await page.request.get(light.icon ?? '');
    expect(icon.status()).toBe(200);
    expect(icon.headers()['content-type']).toBe('image/png');
  });

  test('own colours work from the keyboard, and undo puts them back', async ({ page }) => {
    await signIn(page, 'comms@novahill.example');
    await page.goto('/admin/site-theme');
    await page.getByRole('radio', { name: 'Your own colours' }).check();
    const slider = page.getByRole('slider', { name: 'Main colour' });
    const start = Number(await slider.inputValue());
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveValue(String(start + 1));
    await page.keyboard.press('Home');
    await expect(slider).toHaveAttribute('aria-valuetext', 'Rose');
    await expect(page.getByText('every pairing passes the AA standard')).toBeVisible();
    await page.getByRole('button', { name: 'Undo changes' }).click();
    await expect(page.getByRole('radio', { name: 'Campus Bright' })).toBeChecked();
    await expect(page.getByText('All changes saved')).toBeVisible();
  });

  test('every theme keeps AA contrast on real pages, light and dark', async ({
    page,
    browser,
    baseURL,
  }) => {
    test.setTimeout(420_000);
    await signIn(page, 'comms@novahill.example');
    const themes = [
      ...['royal-navy', 'burgundy', 'ocean-teal', 'royal-purple', 'terracotta', 'graphite'].map(
        (preset) => ({ ...ORIGINAL_THEME, preset }),
      ),
      // The hardest of the custom colours: a bright yellow brand with a yellow highlight.
      { ...ORIGINAL_THEME, preset: 'custom', brandHue: 105, accentHue: 105, strength: 'vivid' },
    ];
    const failures: string[] = [];
    for (const theme of themes) {
      expect(await put(page, '/api/admin/site-theme', theme)).toBe(200);
      for (const scheme of ['light', 'dark'] as const) {
        await asVisitor(
          browser,
          baseURL,
          async (visitor) => {
            for (const path of ['/', '/admissions', '/contact', '/academics']) {
              await visitor.goto(path, { waitUntil: 'networkidle' });
              await visitor.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
              await visitor.waitForTimeout(250);
              const results = await new AxeBuilder({ page: visitor })
                .withRules(['color-contrast'])
                .analyze();
              for (const violation of results.violations) {
                failures.push(
                  `${theme.preset} ${scheme} ${path}: ${violation.nodes
                    .slice(0, 3)
                    .map((node) => `${node.target.join(' ')} ${node.any[0]?.message ?? ''}`)
                    .join(' | ')}`,
                );
              }
            }
          },
          scheme,
        );
      }
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });

  test('content settings: a mistake is explained, then the site follows', async ({
    page,
    browser,
    baseURL,
  }) => {
    await signIn(page, 'comms@novahill.example');
    await page.goto('/admin/content-settings');
    await page.getByRole('switch', { name: 'Show the announcement' }).click();
    await page.getByRole('button', { name: 'Save content settings' }).click();
    const summary = page.getByRole('alert').filter({ hasText: 'Enter the announcement.' });
    await expect(summary.first()).toBeVisible();
    await expect(page.getByLabel('Announcement', { exact: false }).first()).toBeVisible();

    await page.getByRole('textbox', { name: 'Announcement' }).fill('Open day this Saturday');
    await page.getByLabel('Link words').fill('See the dates');
    await page.getByLabel('Link address').fill('/admissions');
    await page.getByRole('radio', { name: 'Main colour' }).check();
    await page.getByRole('switch', { name: 'How admission works' }).click();
    await page.getByRole('button', { name: 'Move This term up' }).click();
    await page.getByRole('button', { name: 'Move This term up' }).click();
    await page.getByLabel('Name for /student-life').fill('School life');
    await page.getByRole('switch', { name: 'Calendar' }).click();
    await page.getByLabel('Footer note').fill('A day and boarding school in Abeokuta.');
    await page.getByLabel('Facebook').fill('https://www.facebook.com/novahill');
    await page.getByRole('button', { name: 'Save content settings' }).click();
    await expect(page.getByText('Content settings saved', { exact: true })).toBeVisible();

    await asVisitor(browser, baseURL, async (visitor) => {
      await visitor.goto('/');
      const bar = visitor.getByRole('complementary', { name: 'Announcement' });
      await expect(bar).toContainText('Open day this Saturday');
      await expect(bar.getByRole('link', { name: 'See the dates' })).toHaveAttribute(
        'href',
        '/admissions',
      );
      const menu = visitor.getByRole('navigation', { name: /main/i }).first();
      await expect(menu.getByRole('link', { name: 'School life' })).toBeVisible();
      await expect(menu.getByRole('link', { name: 'Calendar' })).toHaveCount(0);
      const sections = await visitor
        .locator('[data-story-section]')
        .evaluateAll((items) => items.map((item) => item.getAttribute('data-story-section')));
      expect(sections).not.toContain('how');
      expect(sections.indexOf('term')).toBeLessThan(sections.indexOf('pictures'));
      const footer = visitor.getByRole('contentinfo');
      await expect(footer).toContainText('A day and boarding school in Abeokuta.');
      await expect(footer.getByRole('link', { name: /Facebook/ })).toHaveAttribute(
        'href',
        'https://www.facebook.com/novahill',
      );
      // Hidden from the menu is not closed: the page is still there.
      expect((await visitor.goto('/events'))?.status()).toBe(200);
    });
  });

  test('a site is a demonstration until staff open it to the public', async ({
    page,
    browser,
    baseURL,
  }) => {
    const seen = () =>
      asVisitor(browser, baseURL, async (visitor) => {
        await visitor.goto('/about');
        return {
          notice: await visitor
            .getByRole('complementary', { name: 'About this website' })
            .isVisible(),
          robots: await visitor
            .locator('meta[name="robots"]')
            .first()
            .getAttribute('content', { timeout: 1000 })
            .catch(() => null),
          sitemap: await (await visitor.request.get('/sitemap.xml')).text(),
          robotsTxt: await (await visitor.request.get('/robots.txt')).text(),
        };
      });
    const demo = await seen();
    expect(demo.notice).toBe(true);
    expect(demo.robots).toContain('noindex');
    expect(demo.sitemap).not.toContain('<loc>');
    expect(demo.robotsTxt).not.toContain('Sitemap:');

    await signIn(page, 'comms@novahill.example');
    await page.goto('/admin/content-settings');
    await page.getByRole('radio', { name: 'Open to the public' }).check();
    await page.getByRole('button', { name: 'Save content settings' }).click();
    await expect(page.getByText('Content settings saved', { exact: true })).toBeVisible();

    const open = await seen();
    expect(open.notice).toBe(false);
    expect(open.robots ?? '').not.toContain('noindex');
    expect(open.sitemap).toContain('/admissions</loc>');
    expect(open.robotsTxt).toContain('Sitemap:');
    expect(open.robotsTxt).toContain('Disallow: /admin');
  });

  test('a picture is swapped on the board, seen by a visitor, and undone', async ({
    page,
    browser,
    baseURL,
  }) => {
    await signIn(page, 'comms@novahill.example');
    await page.goto('/admin/pictures');
    const shown = () =>
      asVisitor(browser, baseURL, async (visitor) => {
        await visitor.goto('/careers');
        return visitor.locator('main img').first().getAttribute('src');
      });
    const before = await shown();

    const careers = page.getByRole('region', { name: 'Careers page' });
    await careers.getByRole('button', { name: /^Change picture/ }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('textbox', { name: 'Search pictures by description' }).fill('library');
    await dialog.locator('ul button').first().click();
    await expect(page.getByText('Picture changed', { exact: true })).toBeVisible();
    expect(await shown()).not.toBe(before);

    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('Picture put back', { exact: true })).toBeVisible();
    expect(await shown()).toBe(before);
  });

  test('a library picture is cropped to a square, and can go back to the original', async ({
    page,
  }) => {
    const alt = uniqueName('Picture for the editor test ');
    await signIn(page, 'comms@novahill.example');
    await page.goto('/admin/media');
    await page.locator('input[type="file"]').setInputFiles({
      name: 'editor-test.png',
      mimeType: 'image/png',
      buffer: await sharp({
        create: { width: 1200, height: 800, channels: 3, background: { r: 30, g: 120, b: 80 } },
      })
        .png()
        .toBuffer(),
    });
    await page.getByRole('textbox', { name: 'Description' }).first().fill(alt);
    await page.getByRole('checkbox', { name: /This picture shows no students/ }).check();
    await page.getByRole('button', { name: 'Upload picture' }).click();
    const card = page.getByRole('listitem').filter({ has: page.getByRole('img', { name: alt }) });
    await expect(card).toBeVisible();

    const size = async () => {
      const src = await card.getByRole('img', { name: alt }).getAttribute('src');
      const file = new URL(src ?? '', 'http://x').searchParams.get('url') ?? '';
      const response = await page.request.get(file);
      // The version an edit replaces is gone; the page is about to show the new one.
      if (!response.ok()) return `status ${response.status()}`;
      const { width, height } = await sharp(await response.body()).metadata();
      return `${width}x${height}`;
    };
    const edit = async (change: () => Promise<void>) => {
      await card.getByRole('button', { name: 'Edit picture' }).click();
      await expect(
        page.getByRole('dialog').getByRole('button', { name: 'Save picture' }),
      ).toBeEnabled();
      await change();
      await page.getByRole('dialog').getByRole('button', { name: 'Save picture' }).click();
      await expect(page.getByRole('dialog')).toHaveCount(0);
    };
    try {
      expect(await size()).toBe('1200x800');
      await edit(async () => {
        await page.getByRole('radio', { name: 'Square' }).check();
        await page.getByRole('slider', { name: 'Zoom' }).focus();
        for (let press = 0; press < 5; press += 1) await page.keyboard.press('ArrowRight');
      });
      await expect.poll(size).toBe('640x640');

      // Opening it again starts from the saved edit, and the original is one click away.
      await edit(async () => {
        await expect(page.getByRole('radio', { name: 'Square' })).toBeChecked();
        await page.getByRole('button', { name: 'Back to the original' }).click();
      });
      await expect.poll(size).toBe('1200x800');
    } finally {
      await page.goto('/admin/media');
      await card.getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('button', { name: 'Delete picture' }).click();
      await expect(card).toHaveCount(0);
    }
  });

  test('a teacher cannot open or change any of it (failure path)', async ({ page }) => {
    await signIn(page, 'f.ibrahim@novahill.example');
    const menu = page.getByRole('navigation', { name: 'Staff area' });
    for (const name of ['Site theme', 'Content settings', 'Site pictures']) {
      await expect(menu.getByRole('link', { name })).toHaveCount(0);
    }
    expect(await put(page, '/api/admin/site-theme', ORIGINAL_THEME)).toBe(403);
    expect(
      await put(page, '/api/admin/content/careers/picture', { path: 'intro.photo', ref: '' }),
    ).toBe(403);
    await page.goto('/admin/site-theme');
    await expect(page.getByRole('heading', { level: 1, name: 'Site theme' })).toHaveCount(0);
  });
});
