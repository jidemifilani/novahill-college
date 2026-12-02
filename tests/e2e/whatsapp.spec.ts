import 'dotenv/config';

import { randomUUID } from 'node:crypto';

import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';

import { expectThisSchool } from './helpers';

/**
 * The WhatsApp bot as staff and parents meet it. Nothing here talks to Meta:
 * the practice chat runs the real bot without it, and the inbox test writes a
 * conversation straight to the database (local servers only) and removes it.
 */

const STAFF_PASSWORD = process.env.SEED_STAFF_PASSWORD ?? 'Novahill!Dev2026';
const PARENT_PASSWORD = process.env.SEED_PARENT_PASSWORD ?? 'Parent!2026';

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

const signIn = async (page: Page, email: string) => {
  await page.goto('/staff/login');
  await page.getByLabel('Work email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(STAFF_PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/, { timeout: 60_000 });
};

test.describe('WhatsApp bot', () => {
  test.beforeEach(async ({ page }) => {
    await expectThisSchool(page);
  });

  test('staff can try the bot: words, taps, numbers and asking for a person', async ({ page }) => {
    await signIn(page, 'comms@novahill.example');
    await page.goto('/admin/whatsapp/try', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Start again' }).click();
    // Sending waits until the old chat is gone.
    await expect(page.getByRole('button', { name: 'Start again' })).toBeEnabled();
    const chat = page.getByRole('log', { name: 'Practice chat' });
    const say = async (text: string) => {
      await page.getByRole('textbox', { name: 'Your message' }).fill(text);
      await page.keyboard.press('Enter');
      // One message at a time: the next is taken once this one is answered.
      await expect(chat.getByText(text, { exact: true }).last()).toBeVisible();
      await expect(page.getByText('The bot is typing…')).toHaveCount(0);
    };

    await say('Hello');
    await expect(chat.getByText('1. How to apply')).toBeVisible();
    await chat.getByRole('button', { name: 'School fees' }).click();
    await expect(page.getByText('The bot is typing…')).toHaveCount(0);
    await expect(chat.getByText(/Tuition/).first()).toBeVisible();
    // Only the newest choices can be tapped, as on a phone.
    await expect(chat.getByRole('button', { name: 'School fees' })).toBeDisabled();

    await say('menu');
    await say('10');
    await expect(chat.getByText('A member of staff will reply to you here.')).toBeVisible();
    await expect(chat.getByText('this chat would now wait for staff')).toBeVisible();

    // No phone number on a practice chat, so nothing about a family can be reached.
    await say('my child');
    await expect(chat.getByText(/share your number/)).toBeVisible();
  });

  test('a mistake in the settings is explained and nothing is saved', async ({ page }) => {
    await signIn(page, 'admin@novahill.example');
    await page.goto('/admin/whatsapp/settings', { waitUntil: 'networkidle' });
    await expect(page.getByRole('textbox', { name: 'Callback URL' })).toHaveValue(
      /\/api\/webhooks\/whatsapp$/,
    );
    await page.getByRole('switch', { name: 'Use WhatsApp' }).click();
    await page.getByLabel('Phone number ID').fill('+234 803 111 2222');
    await page.getByLabel('Your password').fill(STAFF_PASSWORD);
    await page.getByRole('button', { name: 'Save WhatsApp settings' }).click();
    await expect(page.getByText(/It is not the phone number itself/).first()).toBeVisible();
    await page.getByLabel('Phone number ID').fill('');
    await page.getByRole('button', { name: 'Save WhatsApp settings' }).click();
    await expect(page.getByText('Enter the access token to switch on.').first()).toBeVisible();
  });

  test('only people with the permission get in', async ({ page }) => {
    await signIn(page, 'k.adeyemi@novahill.example');
    for (const path of ['/admin/whatsapp', '/admin/whatsapp/try', '/admin/whatsapp/settings']) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/admin\/no-access/);
    }
  });

  test('a parent gets a one-time code under My account', async ({ page }) => {
    await page.goto('/parent/login');
    await page.getByLabel('Email').fill('parent@novahill.example');
    await page.getByLabel('Password', { exact: true }).fill(PARENT_PASSWORD);
    await page.getByRole('button', { name: /Sign in/ }).click();
    await page.waitForURL(/\/parent$/);
    await page.goto('/parent/account', { waitUntil: 'networkidle' });
    const card = page.getByRole('region', { name: 'Your child on WhatsApp' });
    await card.getByRole('button', { name: 'Get a WhatsApp code' }).click();
    await expect(card.getByText(/^\d{6}$/)).toBeVisible();
  });

  test('the webhook turns away anyone who is not Meta', async ({ request }) => {
    const get = await request.get(
      '/api/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=guess&hub.challenge=1',
    );
    expect(get.status()).toBe(403);
    const post = await request.post('/api/webhooks/whatsapp', {
      data: { object: 'whatsapp_business_account', entry: [] },
    });
    expect([401, 404]).toContain(post.status());
  });

  test('a waiting chat is found, read, taken over and handed back', async ({ page }) => {
    test.skip(!local || !process.env.DATABASE_URL, 'Needs a local server and its database.');
    const id = randomUUID();
    const name = `Test ${id.slice(0, 8)}`;
    await withDatabase(async (client) => {
      await client.query(
        `INSERT INTO whatsapp_chats (id, "userId", name, mode, "waitingSince", unread, "lastInboundAt", "lastMessageAt", "updatedAt")
         VALUES ($1, $2, $3, 'STAFF', now(), 1, now(), now(), now())`,
        [id, `E2E.${id}`, name],
      );
      const add = (author: string, body: string, isPrivate = false) =>
        client.query(
          `INSERT INTO whatsapp_messages ("chatId", author, body, "isPrivate", status)
           VALUES ($1, $2::"WhatsAppAuthor", $3, $4, 'RECEIVED')`,
          [id, author, body, isPrivate],
        );
      await add('CONTACT', 'Is the school bus running on Friday?');
      await add('BOT', '*Fees* at https://example.com/fees. <img src=x onerror=alert(1)>');
      await add('BOT', '[Report card, sent to the connected parent. Not kept here.]', true);
    });
    try {
      await signIn(page, 'comms@novahill.example');
      await page.goto('/admin/whatsapp?view=waiting');
      await page.getByRole('link', { name }).click();
      await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      await expect(page.getByText('Is the school bus running on Friday?')).toBeVisible();
      await expect(page.locator('main strong', { hasText: 'Fees' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'https://example.com/fees' })).toBeVisible();
      // What people type is shown as text, never run.
      await expect(page.getByText('<img src=x onerror=alert(1)>')).toBeVisible();
      await expect(page.getByText('Report card, sent to the connected parent')).toBeVisible();

      await page.getByRole('button', { name: 'Mark as dealt with' }).click();
      await expect(page.getByRole('button', { name: 'Mark as dealt with' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Hand back to the bot' }).click();
      await expect(page.getByText('The bot is answering', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Take over from the bot' }).click();
      await expect(page.getByText('With staff', { exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'Delete' }).click();
      await page.getByRole('button', { name: 'Delete chat' }).click();
      await expect(page).toHaveURL(/\/admin\/whatsapp$/);
      const left = await withDatabase((client) =>
        client.query('SELECT 1 FROM whatsapp_messages WHERE "chatId" = $1', [id]),
      );
      expect(left.rowCount).toBe(0);
    } finally {
      await withDatabase((client) =>
        client.query('DELETE FROM whatsapp_chats WHERE id = $1', [id]),
      );
    }
  });
});
