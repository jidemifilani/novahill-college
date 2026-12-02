import 'dotenv/config';

import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  test,
  type Browser,
  type BrowserContextOptions,
  type Page,
} from '@playwright/test';
import pg from 'pg';

import { expectThisSchool } from './helpers';

/**
 * Saving the site as an app, and entering scores on a phone. The score test
 * types into a real sheet, so the sheet's scores are read before and put back
 * exactly as they were after; that needs the database, so it only runs
 * against a local server.
 */

const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? 'Novahill!Dev2026';
const PARENT_PASSWORD = process.env.SEED_PARENT_PASSWORD ?? 'Parent!2026';
const STUDENT_PASSWORD = process.env.SEED_STUDENT_PASSWORD ?? 'Student!2026';

const local = new URL(
  process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3100}`,
).hostname.match(/^(localhost|127\.0\.0\.1)$/);

const withDatabase = async <T>(work: (client: pg.Client) => Promise<T>): Promise<T> => {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
};

const PHONE: BrowserContextOptions = {
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  reducedMotion: 'reduce',
};
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Mobile Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';

const withPage = async (
  browser: Browser,
  baseURL: string | undefined,
  options: BrowserContextOptions,
  work: (page: Page) => Promise<void>,
) => {
  const context = await browser.newContext({ baseURL: baseURL ?? '', ...options });
  // The development server's tools button sits in the bottom-left corner, on
  // the phone menu's first tab. Visitors never see it; an error still fails
  // the test, through the page's own checks.
  await context.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = 'nextjs-portal { display: none !important; }';
      document.head.append(style);
    });
  });
  try {
    await work(await context.newPage());
  } finally {
    await context.close();
  }
};

const parentSignIn = async (page: Page, stay = false) => {
  await page.goto('/parent/login', { waitUntil: 'networkidle' });
  await page.getByLabel('Email').fill('parent@novahill.example');
  await page.getByLabel('Password', { exact: true }).fill(PARENT_PASSWORD);
  if (stay) await page.getByRole('checkbox', { name: 'Keep me signed in on this phone' }).check();
  await page.getByRole('button', { name: /Sign in/ }).click();
  await page.waitForURL(/\/parent$/);
};

/** What Chrome does when it is ready to install a site. */
const offerInstall = (page: Page, outcome: 'accepted' | 'dismissed') =>
  page.evaluate((answer) => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    Object.assign(event, {
      prompt: async () => {
        (window as unknown as { asked: boolean }).asked = true;
      },
      userChoice: Promise.resolve({ outcome: answer }),
    });
    window.dispatchEvent(event);
  }, outcome);

const audit = async (page: Page) => {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('nextjs-portal')
    .analyze();
  return violations.map(
    (item) => `${item.id}: ${item.nodes.map((node) => node.target.join(' ')).join(' | ')}`,
  );
};

test.describe('saving the site as an app', () => {
  test.beforeEach(async ({ page }) => {
    await expectThisSchool(page);
  });

  test('every area is its own app, and the browser would install it', async ({ page }) => {
    const seen = new Set<string>();
    for (const [path, manifest, start] of [
      ['/app', '/app-manifest/parents', '/parent'],
      ['/parent/login', '/app-manifest/parents', '/parent'],
      ['/app/students', '/app-manifest/students', '/portal'],
      ['/portal/login', '/app-manifest/students', '/portal'],
      ['/app/staff', '/app-manifest/staff', '/admin'],
      ['/staff/login', '/app-manifest/staff', '/admin'],
      ['/', '/manifest.webmanifest', '/'],
    ] as const) {
      await page.goto(path);
      // One manifest only: with two, a browser would take the first it meets.
      const links = page.locator('link[rel="manifest"]');
      await expect(links).toHaveCount(1);
      await expect(links).toHaveAttribute('href', manifest);
      const body = await (await page.request.get(manifest)).json();
      expect(body.start_url).toBe(start);
      for (const icon of body.icons) {
        expect((await page.request.get(icon.src)).status()).toBe(200);
      }
      seen.add(body.id ?? body.start_url);
    }
    expect(seen.size).toBe(4);

    await page.goto('/app', { waitUntil: 'networkidle' });
    const client = await page.context().newCDPSession(page);
    const found = await client.send('Page.getAppManifest');
    expect(found.errors).toEqual([]);
    const { installabilityErrors } = await client.send('Page.getInstallabilityErrors');
    // A private window may never install; that is the only thing in the way here.
    expect(
      installabilityErrors.map((error) => error.errorId).filter((id) => id !== 'in-incognito'),
    ).toEqual([]);
  });

  test('on Android one button installs it, and a no is respected', async ({ browser, baseURL }) => {
    const options = { ...PHONE, userAgent: ANDROID };
    await withPage(browser, baseURL, options, async (page) => {
      await page.goto('/app', { waitUntil: 'networkidle' });
      // Before the browser offers, the steps are there to follow by hand.
      await expect(page.getByText('Add to Home screen')).toBeVisible();
      await offerInstall(page, 'accepted');
      await page.getByRole('button', { name: 'Install Novahill Parents' }).click();
      await expect(page.getByText('Novahill Parents is being added to your phone')).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { asked: boolean }).asked)).toBe(true);
    });
    await withPage(browser, baseURL, options, async (page) => {
      await page.goto('/app', { waitUntil: 'networkidle' });
      await offerInstall(page, 'dismissed');
      await page.getByRole('button', { name: 'Install Novahill Parents' }).click();
      await expect(page.getByText('Add to Home screen')).toBeVisible();
    });
  });

  test('an offer made before the page has started is not lost', async ({ browser, baseURL }) => {
    await withPage(browser, baseURL, { ...PHONE, userAgent: ANDROID }, async (page) => {
      await page.addInitScript(() => {
        document.addEventListener('DOMContentLoaded', () => {
          const event = new Event('beforeinstallprompt', { cancelable: true });
          Object.assign(event, {
            prompt: async () => undefined,
            userChoice: Promise.resolve({ outcome: 'accepted' }),
          });
          window.dispatchEvent(event);
        });
      });
      await page.goto('/app');
      await expect(page.getByRole('button', { name: 'Install Novahill Parents' })).toBeVisible();
    });
  });

  test('an iPhone gets its own steps, and WhatsApp’s browser is sent to a real one', async ({
    browser,
    baseURL,
  }) => {
    await withPage(browser, baseURL, { ...PHONE, userAgent: IPHONE }, async (page) => {
      await page.goto('/app', { waitUntil: 'networkidle' });
      await expect(page.getByRole('heading', { name: 'On this iPhone or iPad' })).toBeVisible();
      await expect(page.getByText('Add to Home Screen')).toBeVisible();
      await expect(page.getByText('three dots')).toHaveCount(0);
      expect(await audit(page)).toEqual([]);
    });
    await withPage(
      browser,
      baseURL,
      { ...PHONE, userAgent: `${ANDROID.replace('Pixel 8)', 'Pixel 8; wv)')} WhatsApp/2.25` },
      async (page) => {
        await page.goto('/app', { waitUntil: 'networkidle' });
        await expect(page.getByText('Open this page in your own browser first')).toBeVisible();
      },
    );
  });

  test('without scripts the steps for both kinds of phone can be read', async ({
    browser,
    baseURL,
  }) => {
    await withPage(browser, baseURL, { ...PHONE, javaScriptEnabled: false }, async (page) => {
      await page.goto('/app');
      await expect(page.getByRole('heading', { name: 'On an Android phone' })).toBeVisible();
      await expect(page.getByRole('heading', { name: 'On an iPhone or iPad' })).toBeVisible();
    });
  });

  test('a parent stays signed in if they ask, has a menu on the phone, and can sign out everywhere', async ({
    browser,
    baseURL,
  }) => {
    await withPage(browser, baseURL, { ...PHONE, userAgent: ANDROID }, async (page) => {
      await parentSignIn(page, true);
      const cookie = (await page.context().cookies()).find(
        (item) => item.name === 'nhc_parent_session',
      );
      const days = ((cookie?.expires ?? 0) * 1000 - Date.now()) / 86_400_000;
      expect(Math.round(days)).toBe(90);

      // The offer sits below the children, and "Not now" is remembered.
      await page.waitForLoadState('networkidle');
      await expect(
        page.getByRole('heading', { name: 'Keep Novahill Parents on your phone' }),
      ).toBeVisible();
      expect(await audit(page)).toEqual([]);
      await page.getByRole('button', { name: 'Not now' }).click();
      await expect(
        page.getByRole('heading', { name: 'Keep Novahill Parents on your phone' }),
      ).toHaveCount(0);
      await page.reload({ waitUntil: 'networkidle' });
      await expect(
        page.getByRole('heading', { name: 'Keep Novahill Parents on your phone' }),
      ).toHaveCount(0);

      const menu = page.getByRole('navigation', { name: 'Parent portal menu' });
      await expect(menu.getByRole('link', { name: 'My children' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      await menu.getByRole('link', { name: 'Account' }).click();
      await page.waitForURL(/\/parent\/account$/);
      await expect(menu.getByRole('link', { name: 'Account' })).toHaveAttribute(
        'aria-current',
        'page',
      );
      expect(await audit(page)).toEqual([]);
      await page.getByRole('button', { name: 'Sign out everywhere' }).first().click();
      await page
        .getByRole('alertdialog')
        .getByRole('button', { name: 'Sign out everywhere' })
        .click();
      await page.waitForURL(/\/parent\/login/);
      await page.goto('/parent');
      await expect(page).toHaveURL(/\/parent\/login/);
    });
  });

  test('a parent who does not ask is signed out as before', async ({ browser, baseURL }) => {
    await withPage(browser, baseURL, PHONE, async (page) => {
      await parentSignIn(page);
      const cookie = (await page.context().cookies()).find(
        (item) => item.name === 'nhc_parent_session',
      );
      const days = ((cookie?.expires ?? 0) * 1000 - Date.now()) / 86_400_000;
      expect(days).toBeLessThan(8);
      // A cookie kept by a browser is not a session: the server's own clock decides.
      await page.getByRole('button', { name: 'Sign out' }).click();
      await page.waitForURL(/\/parent\/login/);
    });
  });

  test('a student reaches every part of the portal from a phone', async ({ browser, baseURL }) => {
    await withPage(browser, baseURL, { ...PHONE, colorScheme: 'dark' }, async (page) => {
      await page.goto('/portal/login', { waitUntil: 'networkidle' });
      await page.getByLabel('Admission number').fill('NHC/2026/0001');
      await page.getByLabel('Password', { exact: true }).fill(STUDENT_PASSWORD);
      await page.getByRole('button', { name: /Sign in/ }).click();
      await page.waitForURL((url) => url.pathname === '/portal');

      // The message after signing in is readable in the dark theme, above the menu.
      const message = page.locator('[data-sonner-toast]').filter({ hasText: 'Signed in' });
      await expect(message).toBeVisible();
      const contrast = await new AxeBuilder({ page })
        .include('[data-sonner-toast]')
        .withRules(['color-contrast'])
        .analyze();
      expect(contrast.violations).toEqual([]);
      expect(contrast.passes.length).toBeGreaterThan(0);
      const menu = page.getByRole('navigation', { name: 'Student portal menu' });
      // Once it has slid into place.
      await expect
        .poll(async () => {
          const [toastBottom, menuTop] = await Promise.all([
            message.evaluate((element) => element.getBoundingClientRect().bottom),
            menu.evaluate((element) => element.getBoundingClientRect().top),
          ]);
          return toastBottom <= menuTop;
        })
        .toBe(true);
      for (const [name, path] of [
        ['Timetable', '/portal/timetable'],
        ['Homework', '/portal/homework'],
        ['Clubs', '/portal/clubs'],
        ['Account', '/portal/account'],
        ['Overview', '/portal'],
      ] as const) {
        await menu.getByRole('link', { name }).click();
        await page.waitForURL((url) => url.pathname === path);
      }
      expect(await audit(page)).toEqual([]);
    });
  });
});

test.describe('a lost phone', () => {
  test.skip(!local || !process.env.DATABASE_URL, 'Needs a local server and its database.');

  test('an ended session leads to the sign-in page, never round in circles', async ({
    browser,
    baseURL,
  }) => {
    const ended = (column: string, table: string, where: string, value: string) =>
      withDatabase((client) =>
        client.query(
          `UPDATE sessions SET "revokedAt" = now(), "revokedReason" = 'e2e: ended'
           WHERE "revokedAt" IS NULL AND "${column}" = (SELECT id FROM ${table} WHERE ${where} = $1)`,
          [value],
        ),
      );
    for (const area of [
      {
        login: '/parent/login',
        home: /\/parent$/,
        signIn: (page: Page) => parentSignIn(page),
        end: () => ended('guardianId', 'guardians', 'email', 'parent@novahill.example'),
        open: ['/parent', '/parent/account'],
      },
      {
        login: '/portal/login',
        home: /\/portal$/,
        signIn: async (page: Page) => {
          await page.goto('/portal/login', { waitUntil: 'networkidle' });
          await page.getByLabel('Admission number').fill('NHC/2026/0001');
          await page.getByLabel('Password', { exact: true }).fill(STUDENT_PASSWORD);
          await page.getByRole('button', { name: /Sign in/ }).click();
          await page.waitForURL((url) => url.pathname === '/portal');
        },
        end: () => ended('studentId', 'students', '"admissionNumber"', 'NHC/2026/0001'),
        open: ['/portal', '/portal/timetable'],
      },
      {
        login: '/staff/login',
        home: /\/admin$/,
        signIn: async (page: Page) => {
          await page.goto('/staff/login', { waitUntil: 'networkidle' });
          await page.getByLabel('Work email').fill('k.adeyemi@novahill.example');
          await page.getByLabel('Password', { exact: true }).fill(STAFF_PASSWORD);
          await page.getByRole('button', { name: 'Sign in' }).click();
          await expect(page).toHaveURL(/\/admin$/, { timeout: 60_000 });
        },
        end: () => ended('userId', 'users', 'email', 'k.adeyemi@novahill.example'),
        open: ['/admin', '/admin/results'],
      },
    ]) {
      await withPage(browser, baseURL, PHONE, async (page) => {
        await area.signIn(page);
        // Signed in, the sign-in page sends them straight in.
        await page.goto(area.login);
        await expect(page).toHaveURL(area.home);
        await area.end();
        for (const path of area.open) {
          const response = await page.goto(path);
          expect(response?.status()).toBe(200);
          await expect(page).toHaveURL(new RegExp(`${area.login}(\\?|$)`));
          await expect(page.getByRole('button', { name: /Sign in/ })).toBeVisible();
        }
      });
    }
  });

  test('signed out from elsewhere, it forgets the report cards it kept', async ({
    browser,
    baseURL,
  }) => {
    await withPage(
      browser,
      baseURL,
      { ...PHONE, userAgent: ANDROID, serviceWorkers: 'allow' },
      async (page) => {
        const kept = () =>
          page.evaluate(async () =>
            (await caches.has('nhc-private'))
              ? (await (await caches.open('nhc-private')).keys()).length
              : 0,
          );
        await parentSignIn(page, true);
        // Registered on production builds only; "ready" never settles without one.
        const ready = await page.evaluate(async () => {
          if (!('serviceWorker' in navigator)) return false;
          const registered = navigator.serviceWorker.ready.then(() => true);
          const none = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 10_000));
          return Promise.race([registered, none]);
        });
        test.skip(!ready, 'The service worker runs on production builds only.');
        // Opened again with the service worker in charge, so a copy is kept.
        await page.reload({ waitUntil: 'networkidle' });
        await expect.poll(kept).toBeGreaterThan(0);

        // "Sign out everywhere" from another phone.
        await withDatabase((client) =>
          client.query(
            `UPDATE sessions SET "revokedAt" = now(), "revokedReason" = 'e2e: lost phone'
             WHERE "revokedAt" IS NULL AND "guardianId" =
               (SELECT id FROM guardians WHERE email = 'parent@novahill.example')`,
          ),
        );
        await page.goto('/parent');
        await expect(page).toHaveURL(/\/parent\/login/);
        await expect.poll(kept).toBe(0);
      },
    );
  });
});

type Sheet = { classId: string; subjectId: string; termId: string };
type Score = Record<string, unknown>;

test.describe('entering scores on a phone', () => {
  test.skip(!local || !process.env.DATABASE_URL, 'Needs a local server and its database.');
  let sheet: Sheet;
  let before: Score[] = [];
  const href = () =>
    `/admin/results/sheet?classId=${sheet.classId}&subjectId=${sheet.subjectId}&termId=${sheet.termId}`;

  const rowsOf = (client: pg.Client) =>
    client.query<Score>(
      `SELECT id, "studentId", "subjectId", "termId", "classId", ca1, ca2, exam, total, grade,
              "enteredById", "createdAt"::text, "updatedAt"::text
       FROM score_entries WHERE "classId" = $1 AND "subjectId" = $2 AND "termId" = $3`,
      [sheet.classId, sheet.subjectId, sheet.termId],
    );

  test.beforeAll(async () => {
    await withDatabase(async (client) => {
      // A sheet this teacher owns, in the current term, that is not published.
      const found = await client.query<Sheet>(
        `SELECT a."classId", a."subjectId", t.id AS "termId"
         FROM teaching_assignments a
         JOIN users u ON u.id = a."userId" AND u.email = 'k.adeyemi@novahill.example'
         JOIN terms t ON t."isCurrent"
         WHERE NOT EXISTS (SELECT 1 FROM result_publications p
                           WHERE p."classId" = a."classId" AND p."termId" = t.id)
         ORDER BY a.id LIMIT 1`,
      );
      if (!found.rows[0]) return;
      sheet = found.rows[0];
      before = (await rowsOf(client)).rows;
    });
  });

  test.beforeEach(async () => {
    test.skip(!sheet, 'The seeded teacher has no unpublished sheet this term.');
    await withDatabase((client) =>
      client.query(
        'DELETE FROM score_entries WHERE "classId" = $1 AND "subjectId" = $2 AND "termId" = $3',
        [sheet.classId, sheet.subjectId, sheet.termId],
      ),
    );
  });

  test.afterEach(async () => {
    if (!sheet) return;
    await withDatabase(async (client) => {
      await client.query('BEGIN');
      await client.query(
        'DELETE FROM score_entries WHERE "classId" = $1 AND "subjectId" = $2 AND "termId" = $3',
        [sheet.classId, sheet.subjectId, sheet.termId],
      );
      for (const row of before) {
        const columns = Object.keys(row);
        await client.query(
          `INSERT INTO score_entries (${columns.map((name) => `"${name}"`).join(', ')})
           VALUES (${columns.map((_, index) => `$${index + 1}`).join(', ')})`,
          Object.values(row),
        );
      }
      await client.query('COMMIT');
    });
  });

  const signIn = async (page: Page) => {
    await page.goto('/staff/login', { waitUntil: 'networkidle' });
    await page.getByLabel('Work email').fill('k.adeyemi@novahill.example');
    await page.getByLabel('Password', { exact: true }).fill(STAFF_PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 60_000 });
  };
  const inDatabase = async () =>
    withDatabase(async (client) =>
      (await rowsOf(client)).rows
        .map((row) => [row.ca1, row.ca2, row.exam].map((value) => value ?? '-').join('/'))
        .sort(),
    );
  const boxes = (page: Page, part: string) =>
    page.getByRole('textbox', { name: new RegExp(`^${part} for `) });

  test('type, and it saves, moves on and survives losing the network', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(180_000);
    await withPage(browser, baseURL, { ...PHONE, userAgent: ANDROID }, async (page) => {
      await signIn(page);
      // The dashboard opens on the teacher's sheets.
      await expect(page.getByRole('heading', { name: 'My score sheets' })).toBeVisible();
      await page.goto(href(), { waitUntil: 'networkidle' });

      // One part at a time, nothing to scroll sideways.
      await expect(boxes(page, 'Test 1').first()).toBeVisible();
      await expect(boxes(page, 'Exam').first()).toBeHidden();
      const [scroll, client] = await page.evaluate(() => [
        document.documentElement.scrollWidth,
        document.documentElement.clientWidth,
      ]);
      expect(scroll).toBeLessThanOrEqual(client as number);
      expect(await audit(page)).toEqual([]);

      // Two digits move on to the next student without touching the screen.
      await boxes(page, 'Test 1').nth(0).click();
      await page.keyboard.type('151207', { delay: 40 });
      await expect(boxes(page, 'Test 1').nth(0)).toHaveValue('15');
      await expect(boxes(page, 'Test 1').nth(1)).toHaveValue('12');
      await expect(boxes(page, 'Test 1').nth(2)).toHaveValue('07');
      await expect(page.getByText(/Saved at/)).toBeVisible();
      expect(await inDatabase()).toEqual(['12/-/-', '15/-/-', '7/-/-']);

      // No network: keep typing, nothing is lost, even if the page is closed.
      await page.getByText('Test 2', { exact: true }).first().click();
      await expect(boxes(page, 'Test 2').first()).toBeVisible();
      await page.context().setOffline(true);
      await boxes(page, 'Test 2').nth(0).click();
      await page.keyboard.type('18', { delay: 40 });
      await expect(page.getByText(/kept on this device/).first()).toBeVisible();
      expect(await inDatabase()).toEqual(['12/-/-', '15/-/-', '7/-/-']);

      // The page is thrown away without saving, as a dead battery would do.
      // (Saves are cut first: with the network back the sheet saves at once.)
      page.on('dialog', (dialog) => void dialog.accept());
      await page.route('**/api/admin/results/sheet', (route) => route.abort());
      await page.context().setOffline(false);
      await page.goto('/admin/results', { waitUntil: 'networkidle' });
      expect(await inDatabase()).toEqual(['12/-/-', '15/-/-', '7/-/-']);
      await page.unroute('**/api/admin/results/sheet');
      await page.goto(href(), { waitUntil: 'networkidle' });
      await expect(page.getByText('Your earlier work is here')).toBeVisible();
      await expect.poll(inDatabase, { timeout: 15_000 }).toEqual(['12/-/-', '15/18/-', '7/-/-']);
    });
  });

  test('a score the exams office changed meanwhile is never overwritten unseen', async ({
    browser,
    baseURL,
  }) => {
    await withPage(browser, baseURL, { ...PHONE, userAgent: ANDROID }, async (page) => {
      await signIn(page);
      await page.goto(href(), { waitUntil: 'networkidle' });
      const first = boxes(page, 'Test 1').first();
      const id = (await first.getAttribute('id')) ?? '';
      const studentId = id.replace(/^score-/, '').replace(/-ca1$/, '');
      await withDatabase((client) =>
        client.query(
          `INSERT INTO score_entries ("studentId", "subjectId", "termId", "classId", ca1, "updatedAt")
           VALUES ($1, $2, $3, $4, 14, now())`,
          [studentId, sheet.subjectId, sheet.termId, sheet.classId],
        ),
      );
      await first.fill('9');
      await expect(page.getByText('Somebody else changed a score')).toBeVisible();
      expect(await inDatabase()).toEqual(['14/-/-']);
      await page.getByRole('button', { name: 'Keep mine' }).click();
      await expect.poll(inDatabase).toEqual(['9/-/-']);
      await expect(page.getByText('Somebody else changed a score')).toHaveCount(0);
    });
  });

  test('on a computer: a pasted list finds its students, and undo takes it back', async ({
    page,
  }) => {
    await signIn(page);
    await page.goto(href(), { waitUntil: 'networkidle' });
    const names = await boxes(page, 'Exam').evaluateAll((items) =>
      items
        .slice(0, 3)
        .map((item) => (item.getAttribute('aria-label') ?? '').replace('Exam for ', '')),
    );
    // Backwards, with the first name first, as another system might list them.
    const list = names
      .map((name, index) => `${name.split(', ').reverse().join(' ')}\t${50 + index}`)
      .reverse()
      .join('\n');
    await boxes(page, 'Exam').first().click();
    await page.evaluate((text) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      document.activeElement?.dispatchEvent(
        new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }),
      );
    }, list);
    for (const index of [0, 1, 2]) {
      await expect(boxes(page, 'Exam').nth(index)).toHaveValue(String(50 + index));
    }
    await expect.poll(inDatabase).toEqual(['-/-/50', '-/-/51', '-/-/52']);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(boxes(page, 'Exam').first()).toHaveValue('');
    await expect.poll(inDatabase).toEqual(['-/-/-', '-/-/-', '-/-/-']);
    expect(await audit(page)).toEqual([]);
  });

  test('scripts in any order: find, score, next', async ({ page }) => {
    await signIn(page);
    await page.goto(href(), { waitUntil: 'networkidle' });
    const label = (await boxes(page, 'Test 1').nth(2).getAttribute('aria-label')) ?? '';
    const name = label.replace('Test 1 for ', '');
    const find = page.getByRole('textbox', { name: 'Find a student' });
    await find.fill(name.replace(',', ''));
    await expect(boxes(page, 'Test 1')).not.toHaveCount(0);
    await find.press('Enter');
    await page.keyboard.type('16');
    await page.keyboard.press('Enter');
    await expect(find).toBeFocused();
    await expect(find).toHaveValue('');
    await expect(page.getByRole('textbox', { name: label, exact: true })).toHaveValue('16');
    await expect.poll(inDatabase).toEqual(['16/-/-']);
  });
});
