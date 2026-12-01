import 'server-only';

import { cache } from 'react';
import { z } from 'zod';

import { ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { keyedHash, openSecret, sealSecret } from '@/lib/auth/secret-box';
import { db } from '@/lib/db';
import { isProduction, serverEnv } from '@/lib/env';
import { assertCan } from '@/lib/rbac/guard';
import { whatsAppSettingsSchema } from '@/lib/validation/whatsapp';

import { confirmPassword } from '../payments/settings';
import { alertSecurityEvent } from '../security-alerts';
import { auditActorFor, auditContextFor, type ServiceActor } from '../types';

/**
 * How the school is connected to WhatsApp, and how the bot behaves.
 *
 * Entered by the Super Admin in the staff area. Keys are encrypted at rest
 * (AES-256-GCM, derived from AUTH_SECRET), never sent back to a browser and
 * shown only as their last four characters. Environment variables still work
 * as a fallback for a key with nothing saved here.
 */

const SETTING_KEY = 'whatsapp.config';
const SEAL_PURPOSE = 'whatsapp-keys';

export const DEFAULT_AI_DAILY_LIMIT = 200;

const sealed = z.string().nullable().default(null);
const storedSchema = z.object({
  enabled: z.boolean().default(false),
  phoneNumberId: z.string().default(''),
  tokenSealed: sealed,
  tokenLast4: sealed,
  appSecretSealed: sealed,
  appSecretLast4: sealed,
  /** The number people write to, learned from Meta by "Test connection". */
  displayPhone: z.string().default(''),
  verifiedName: z.string().default(''),
  botEnabled: z.boolean().default(true),
  welcome: z.string().default(''),
  aiEnabled: z.boolean().default(false),
  aiKeySealed: sealed,
  aiKeyLast4: sealed,
  aiDailyLimit: z.number().int().min(1).max(5000).default(DEFAULT_AI_DAILY_LIMIT),
  updatedAt: z.string().nullable().default(null),
});
type Stored = z.output<typeof storedSchema>;

const EMPTY: Stored = storedSchema.parse({});

const seal = (value: string) => sealSecret(value, serverEnv.AUTH_SECRET, SEAL_PURPOSE);
const open = (value: string | null) =>
  value ? openSecret(value, serverEnv.AUTH_SECRET, SEAL_PURPOSE) : null;

const loadStored = cache(async (): Promise<Stored> => {
  const row = await db.setting.findUnique({ where: { key: SETTING_KEY }, select: { value: true } });
  const parsed = storedSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : EMPTY;
});

export type WhatsAppConnection =
  /** Nothing is sent. */
  | { mode: 'off' }
  /** Development: messages are printed to the server console. */
  | { mode: 'log' }
  | { mode: 'cloud'; token: string; phoneNumberId: string };

export type WhatsAppConfig = {
  connection: WhatsAppConnection;
  /** Signs incoming messages. Without it the webhook accepts nothing. */
  appSecret: string | null;
  phoneNumberId: string | null;
  displayPhone: string;
  bot: { enabled: boolean; welcome: string };
  ai: { enabled: boolean; apiKey: string | null; dailyLimit: number };
};

export const getWhatsAppConfig = async (): Promise<WhatsAppConfig> => {
  const stored = await loadStored();
  const savedToken = open(stored.tokenSealed);
  const token = savedToken ?? serverEnv.WHATSAPP_TOKEN ?? null;
  const phoneNumberId = stored.phoneNumberId || serverEnv.WHATSAPP_PHONE_NUMBER_ID || null;
  const aiKey = open(stored.aiKeySealed) ?? serverEnv.ANTHROPIC_API_KEY ?? null;

  let connection: WhatsAppConnection;
  if (serverEnv.WHATSAPP_TRANSPORT === 'off') {
    connection = { mode: 'off' };
  } else if (savedToken) {
    // Keys saved in the staff area follow the switch beside them.
    connection =
      stored.enabled && phoneNumberId
        ? { mode: 'cloud', token: savedToken, phoneNumberId }
        : { mode: 'off' };
  } else if (serverEnv.WHATSAPP_TRANSPORT === 'cloud' && token && phoneNumberId) {
    connection = { mode: 'cloud', token, phoneNumberId };
  } else {
    connection = { mode: serverEnv.WHATSAPP_TRANSPORT ?? (isProduction ? 'off' : 'log') } as
      { mode: 'off' } | { mode: 'log' };
  }
  return {
    connection,
    appSecret: open(stored.appSecretSealed) ?? serverEnv.WHATSAPP_APP_SECRET ?? null,
    phoneNumberId,
    displayPhone: stored.displayPhone,
    bot: { enabled: stored.botEnabled, welcome: stored.welcome },
    ai: {
      enabled: stored.aiEnabled && aiKey !== null,
      apiKey: aiKey,
      dailyLimit: stored.aiDailyLimit,
    },
  };
};

/**
 * The word Meta must repeat when the webhook is connected. Derived from
 * AUTH_SECRET, so there is nothing to make up, store or lose.
 */
export const webhookVerifyToken = (): string =>
  keyedHash('whatsapp', serverEnv.AUTH_SECRET, 'whatsapp-webhook-verify').slice(0, 40);

export const webhookUrl = (): string =>
  `${serverEnv.APP_URL.replace(/\/$/, '')}/api/webhooks/whatsapp`;

/** The connected number, for "Chat on WhatsApp" links; empty when there is none. */
export const connectedNumber = async (): Promise<string> => {
  const config = await getWhatsAppConfig();
  return config.connection.mode === 'cloud' ? config.displayPhone : '';
};

// ── Staff area ──────────────────────────────────────────────────────────────

const lastFour = (value: string) => value.slice(-4);

export const getWhatsAppSettingsView = async (actor: ServiceActor) => {
  assertCan(actor, 'whatsapp.configure');
  const [stored, config] = await Promise.all([loadStored(), getWhatsAppConfig()]);
  const fromEnv = {
    token: !open(stored.tokenSealed) && Boolean(serverEnv.WHATSAPP_TOKEN),
    appSecret: !open(stored.appSecretSealed) && Boolean(serverEnv.WHATSAPP_APP_SECRET),
    aiKey: !open(stored.aiKeySealed) && Boolean(serverEnv.ANTHROPIC_API_KEY),
  };
  return {
    mode: config.connection.mode,
    enabled: stored.enabled,
    phoneNumberId: stored.phoneNumberId,
    tokenLast4: open(stored.tokenSealed) ? stored.tokenLast4 : null,
    appSecretLast4: open(stored.appSecretSealed) ? stored.appSecretLast4 : null,
    displayPhone: stored.displayPhone,
    verifiedName: stored.verifiedName,
    botEnabled: stored.botEnabled,
    welcome: stored.welcome,
    aiEnabled: stored.aiEnabled,
    aiKeyLast4: open(stored.aiKeySealed) ? stored.aiKeyLast4 : null,
    aiDailyLimit: stored.aiDailyLimit,
    updatedAt: stored.updatedAt,
    fromEnv,
    switchedOff: serverEnv.WHATSAPP_TRANSPORT === 'off',
    webhook: { url: webhookUrl(), verifyToken: webhookVerifyToken() },
    canReceive: config.appSecret !== null && config.phoneNumberId !== null,
  };
};

export type WhatsAppSettingsView = Awaited<ReturnType<typeof getWhatsAppSettingsView>>;

/** What the audit log may hold: switches and last four characters, never a key. */
const summary = (stored: Stored) => ({
  enabled: stored.enabled,
  phoneNumberId: stored.phoneNumberId || null,
  accessToken: stored.tokenLast4 ? `ending ${stored.tokenLast4}` : null,
  appSecret: stored.appSecretLast4 ? `ending ${stored.appSecretLast4}` : null,
  botEnabled: stored.botEnabled,
  welcome: stored.welcome || null,
  aiEnabled: stored.aiEnabled,
  aiKey: stored.aiKeyLast4 ? `ending ${stored.aiKeyLast4}` : null,
  aiDailyLimit: stored.aiDailyLimit,
});

const write = async (actor: ServiceActor, before: Stored, next: Stored) =>
  db.$transaction(async (tx) => {
    await tx.setting.upsert({
      where: { key: SETTING_KEY },
      create: { key: SETTING_KEY, value: next, updatedById: actor.id },
      update: { value: next, updatedById: actor.id },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'SETTING_UPDATED',
        entityType: 'WhatsAppSettings',
        entityLabel: 'WhatsApp',
        before: summary(before),
        after: summary(next),
        ...auditContextFor(actor),
      },
      tx,
    );
  });

const freshStored = async (): Promise<Stored> => {
  const row = await db.setting.findUnique({ where: { key: SETTING_KEY }, select: { value: true } });
  const parsed = storedSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : EMPTY;
};

export const saveWhatsAppSettings = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'whatsapp.configure');
  const data = parseWith(whatsAppSettingsSchema, input);
  await confirmPassword(actor, data.currentPassword, 'currentPassword');

  const before = await freshStored();
  const keep = data.removeKeys ? EMPTY : before;
  const next: Stored = {
    ...before,
    enabled: data.enabled && !data.removeKeys,
    phoneNumberId: data.removeKeys ? '' : data.phoneNumberId,
    tokenSealed: data.accessToken ? seal(data.accessToken) : keep.tokenSealed,
    tokenLast4: data.accessToken ? lastFour(data.accessToken) : keep.tokenLast4,
    appSecretSealed: data.appSecret ? seal(data.appSecret) : keep.appSecretSealed,
    appSecretLast4: data.appSecret ? lastFour(data.appSecret) : keep.appSecretLast4,
    botEnabled: data.botEnabled,
    welcome: data.welcome,
    aiEnabled: data.aiEnabled && !data.removeAiKey,
    aiKeySealed: data.aiKey ? seal(data.aiKey) : data.removeAiKey ? null : before.aiKeySealed,
    aiKeyLast4: data.aiKey ? lastFour(data.aiKey) : data.removeAiKey ? null : before.aiKeyLast4,
    aiDailyLimit: data.aiDailyLimit,
    updatedAt: new Date().toISOString(),
  };
  // A different number or token may be a different account: ask Meta again.
  if (next.phoneNumberId !== before.phoneNumberId || data.accessToken || data.removeKeys) {
    next.displayPhone = '';
    next.verifiedName = '';
  }

  const problems: { path: string; message: string }[] = [];
  if (next.enabled) {
    if (!next.phoneNumberId && !serverEnv.WHATSAPP_PHONE_NUMBER_ID) {
      problems.push({ path: 'phoneNumberId', message: 'Enter the phone number ID to switch on.' });
    }
    if (!open(next.tokenSealed) && !serverEnv.WHATSAPP_TOKEN) {
      problems.push({ path: 'accessToken', message: 'Enter the access token to switch on.' });
    }
    if (!open(next.appSecretSealed) && !serverEnv.WHATSAPP_APP_SECRET) {
      problems.push({
        path: 'appSecret',
        message: 'Enter the app secret to switch on. It proves incoming messages are from Meta.',
      });
    }
  }
  if (next.aiEnabled && !open(next.aiKeySealed) && !serverEnv.ANTHROPIC_API_KEY) {
    problems.push({ path: 'aiKey', message: 'Enter a Claude API key to switch on AI answers.' });
  }
  if (problems.length > 0) throw new ValidationError(problems);

  await write(actor, before, next);
  if (data.accessToken || data.appSecret || data.aiKey || data.removeKeys || data.removeAiKey) {
    await alertSecurityEvent(actor, {
      title: 'WhatsApp keys changed',
      detail:
        'The WhatsApp or AI keys were changed or removed. Whoever holds these keys can write to families as the school. If you did not expect this, sign in, check WhatsApp settings and the audit log, and replace the keys at Meta and Anthropic.',
    });
  }
};

/** Remembers the number Meta says these keys belong to. */
export const rememberNumber = async (
  actor: ServiceActor,
  found: { displayPhone: string; verifiedName: string },
) => {
  assertCan(actor, 'whatsapp.configure');
  const before = await freshStored();
  const next = {
    ...before,
    displayPhone: found.displayPhone.slice(0, 40),
    verifiedName: found.verifiedName.slice(0, 120),
  };
  if (JSON.stringify(next) !== JSON.stringify(before)) await write(actor, before, next);
};
