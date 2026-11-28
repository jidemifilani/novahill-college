import 'server-only';

import { cache } from 'react';
import { z } from 'zod';

import { RateLimitError, ValidationError } from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { verifyPassword } from '@/lib/auth/password';
import { openSecret, sealSecret } from '@/lib/auth/secret-box';
import { db } from '@/lib/db';
import { isProduction, serverEnv } from '@/lib/env';
import {
  keyMode,
  lastFour,
  PROVIDER_LABEL,
  type KeyMode,
  type ProviderName,
  type RealProvider,
} from '@/lib/payments/providers';
import { consumeRateLimit, peekRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import { paymentSettingsSchema } from '@/lib/validation/payments';

import { alertSecurityEvent } from '../security-alerts';
import { auditActorFor, auditContextFor, type ServiceActor } from '../types';

/**
 * Online payment settings, entered by the Super Admin on the dashboard.
 *
 * Secret keys and the Flutterwave secret hash are encrypted at rest
 * (AES-256-GCM, a key derived from AUTH_SECRET), never sent back to a
 * browser, and only ever shown as their last four characters. Saving needs
 * the admin's password, is rate limited, audited without the secrets, and
 * emails the security contact: a changed key could send fees elsewhere.
 *
 * Keys in environment variables still work, as a fallback for a provider
 * with nothing saved here. PAYMENTS_PROVIDER=off switches everything off.
 */

const SETTING_KEY = 'payments.config';
const SEAL_PURPOSE = 'payment-keys';

const storedProviderSchema = z.object({
  enabled: z.boolean().default(false),
  publicKey: z.string().default(''),
  secretKeySealed: z.string().nullable().default(null),
  secretKeyLast4: z.string().nullable().default(null),
  secretHashSealed: z.string().nullable().default(null),
  updatedAt: z.string().nullable().default(null),
});
const storedSchema = z.object({
  paystack: storedProviderSchema.optional(),
  flutterwave: storedProviderSchema.optional(),
});
type StoredProvider = z.output<typeof storedProviderSchema>;
type Stored = z.output<typeof storedSchema>;

const EMPTY_PROVIDER: StoredProvider = storedProviderSchema.parse({});

const seal = (value: string) => sealSecret(value, serverEnv.AUTH_SECRET, SEAL_PURPOSE);
const open = (value: string | null) =>
  value ? openSecret(value, serverEnv.AUTH_SECRET, SEAL_PURPOSE) : null;

const loadStored = async (): Promise<Stored> => {
  const row = await db.setting.findUnique({ where: { key: SETTING_KEY }, select: { value: true } });
  const parsed = storedSchema.safeParse(row?.value ?? {});
  return parsed.success ? parsed.data : {};
};

// ── Resolution ──────────────────────────────────────────────────────────────

export type ResolvedProvider = {
  name: ProviderName;
  label: string;
  secretKey: string;
  publicKey: string;
  /** Flutterwave only: the value its webhooks carry in the verif-hash header. */
  webhookHash: string | null;
  mode: KeyMode;
  source: 'dashboard' | 'environment' | 'simulator';
  enabled: boolean;
};

const SIMULATOR: ResolvedProvider = {
  name: 'simulator',
  label: PROVIDER_LABEL.simulator,
  secretKey: '',
  publicKey: '',
  webhookHash: null,
  mode: 'test',
  source: 'simulator',
  enabled: true,
};

const ENV_KEYS: Record<
  RealProvider,
  () => { secret?: string | undefined; hash?: string | undefined }
> = {
  paystack: () => ({ secret: serverEnv.PAYSTACK_SECRET_KEY }),
  flutterwave: () => ({
    secret: serverEnv.FLUTTERWAVE_SECRET_KEY,
    hash: serverEnv.FLUTTERWAVE_SECRET_HASH,
  }),
};

const resolveReal = (
  name: RealProvider,
  stored: StoredProvider | undefined,
): ResolvedProvider | null => {
  const saved = open(stored?.secretKeySealed ?? null);
  if (saved) {
    return {
      name,
      label: PROVIDER_LABEL[name],
      secretKey: saved,
      publicKey: stored?.publicKey ?? '',
      webhookHash: open(stored?.secretHashSealed ?? null),
      mode: keyMode(saved) ?? 'test',
      source: 'dashboard',
      enabled: stored?.enabled ?? false,
    };
  }
  const fromEnv = ENV_KEYS[name]();
  if (!fromEnv.secret) return null;
  return {
    name,
    label: PROVIDER_LABEL[name],
    secretKey: fromEnv.secret,
    publicKey: '',
    webhookHash: fromEnv.hash ?? null,
    mode: keyMode(fromEnv.secret) ?? 'test',
    source: 'environment',
    // Switched off on the dashboard wins over a key in the environment.
    enabled: stored?.enabled !== false,
  };
};

/**
 * Every provider that has keys, switched on or not. Used to verify payments
 * already started, so switching a provider off never strands one.
 */
export const configuredProviders = cache(async (): Promise<ResolvedProvider[]> => {
  if (serverEnv.PAYMENTS_PROVIDER === 'off') return [];
  if (serverEnv.PAYMENTS_PROVIDER === 'simulator') return isProduction ? [] : [SIMULATOR];
  const stored = await loadStored();
  const real = (['paystack', 'flutterwave'] as const)
    .map((name) => resolveReal(name, stored[name]))
    .filter((provider): provider is ResolvedProvider => provider !== null);
  // Outside production, the simulator stands in until a real provider is on.
  return !isProduction && !real.some((provider) => provider.enabled) ? [...real, SIMULATOR] : real;
});

/** Providers a payer may choose now, in display order. */
export const checkoutProviders = async (): Promise<ResolvedProvider[]> =>
  (await configuredProviders()).filter((provider) => provider.enabled);

export const findProvider = async (name: ProviderName) =>
  (await configuredProviders()).find((provider) => provider.name === name) ?? null;

// ── Admin view ──────────────────────────────────────────────────────────────

export type ProviderView = {
  enabled: boolean;
  publicKey: string;
  secretKeyLast4: string | null;
  secretHashSet: boolean;
  mode: KeyMode | null;
  source: 'dashboard' | 'environment' | null;
  updatedAt: string | null;
};

const viewFor = (name: RealProvider, stored: StoredProvider | undefined): ProviderView => {
  const resolved = resolveReal(name, stored);
  return {
    enabled: resolved?.enabled ?? false,
    publicKey: stored?.publicKey ?? '',
    secretKeyLast4:
      resolved?.source === 'dashboard'
        ? (stored?.secretKeyLast4 ?? null)
        : resolved
          ? lastFour(resolved.secretKey)
          : null,
    secretHashSet: Boolean(resolved?.webhookHash),
    mode: resolved?.mode ?? null,
    source: resolved?.source === 'simulator' ? null : (resolved?.source ?? null),
    updatedAt: stored?.updatedAt ?? null,
  };
};

export const getPaymentSettingsView = async (actor: ServiceActor) => {
  assertCan(actor, 'payment.configure');
  const stored = await loadStored();
  return {
    paystack: viewFor('paystack', stored.paystack),
    flutterwave: viewFor('flutterwave', stored.flutterwave),
    switchedOff: serverEnv.PAYMENTS_PROVIDER === 'off',
    simulatorActive: (await checkoutProviders()).some((provider) => provider.name === 'simulator'),
    webhookUrls: {
      paystack: `${serverEnv.APP_URL.replace(/\/$/, '')}/api/webhooks/paystack`,
      flutterwave: `${serverEnv.APP_URL.replace(/\/$/, '')}/api/webhooks/flutterwave`,
    },
  };
};

// ── Saving ──────────────────────────────────────────────────────────────────

/** Re-asks for the admin's password before a sensitive change. Five wrong tries per 15 minutes. */
export const confirmPassword = async (actor: ServiceActor, password: string, field: string) => {
  // Only wrong passwords count, so saving several times in a row is fine.
  const state = await peekRateLimit('step-up', actor.id);
  if (!state.allowed) throw new RateLimitError(state.retryAfter);
  const user = await db.user.findUnique({
    where: { id: actor.id },
    select: { passwordHash: true },
  });
  if (!user?.passwordHash || !(await verifyPassword(password, user.passwordHash))) {
    await consumeRateLimit('step-up', actor.id);
    throw new ValidationError([{ path: field, message: 'That password is not right.' }]);
  }
};

const summary = (provider: StoredProvider | undefined) => ({
  enabled: provider?.enabled ?? false,
  publicKey: provider?.publicKey || null,
  secretKey: provider?.secretKeyLast4 ? `ending ${provider.secretKeyLast4}` : null,
  secretHash: provider?.secretHashSealed ? 'set' : null,
});

export const savePaymentSettings = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'payment.configure');
  const data = parseWith(paymentSettingsSchema, input);
  await confirmPassword(actor, data.currentPassword, 'currentPassword');

  const before = await loadStored();
  const now = new Date().toISOString();
  const next: Stored = {};
  const problems: { path: string; message: string }[] = [];

  for (const name of ['paystack', 'flutterwave'] as const) {
    const incoming = data[name];
    const previous = before[name] ?? EMPTY_PROVIDER;
    if (incoming.removeKeys) {
      next[name] = { ...EMPTY_PROVIDER, updatedAt: now };
      continue;
    }
    const secretKeySealed = incoming.secretKey
      ? seal(incoming.secretKey)
      : previous.secretKeySealed;
    const secretKeyLast4 = incoming.secretKey
      ? lastFour(incoming.secretKey)
      : previous.secretKeyLast4;
    const secretHashSealed =
      name === 'flutterwave' && 'secretHash' in incoming && incoming.secretHash
        ? seal(incoming.secretHash)
        : previous.secretHashSealed;
    const secret = incoming.secretKey || open(previous.secretKeySealed) || ENV_KEYS[name]().secret;
    if (incoming.enabled && !secret) {
      problems.push({
        path: `${name}.secretKey`,
        message: `Enter the ${PROVIDER_LABEL[name]} secret key to switch it on.`,
      });
    }
    const hash =
      (name === 'flutterwave' && 'secretHash' in incoming && incoming.secretHash) ||
      open(previous.secretHashSealed) ||
      (name === 'flutterwave' ? ENV_KEYS.flutterwave().hash : null);
    if (name === 'flutterwave' && incoming.enabled && !hash) {
      problems.push({
        path: 'flutterwave.secretHash',
        message:
          'Enter the secret hash from your Flutterwave webhook settings, so payments are confirmed even if a parent closes the page.',
      });
    }
    const publicKey = incoming.publicKey || previous.publicKey;
    if (publicKey && secret && keyMode(publicKey) !== keyMode(secret)) {
      problems.push({
        path: `${name}.publicKey`,
        message: 'The public and secret keys must both be test keys or both be live keys.',
      });
    }
    const changed =
      incoming.enabled !== previous.enabled ||
      Boolean(incoming.secretKey) ||
      publicKey !== previous.publicKey ||
      secretHashSealed !== previous.secretHashSealed;
    next[name] = {
      enabled: incoming.enabled,
      publicKey,
      secretKeySealed,
      secretKeyLast4,
      secretHashSealed,
      updatedAt: changed ? now : previous.updatedAt,
    };
  }
  if (problems.length > 0) throw new ValidationError(problems);

  await db.$transaction(async (tx) => {
    await tx.setting.upsert({
      where: { key: SETTING_KEY },
      create: { key: SETTING_KEY, value: next, updatedById: actor.id },
      update: { value: next, updatedById: actor.id },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'PaymentSettings',
        entityLabel: 'Online payments',
        // Never the secrets themselves: on/off, public keys and last four only.
        before: { paystack: summary(before.paystack), flutterwave: summary(before.flutterwave) },
        after: { paystack: summary(next.paystack), flutterwave: summary(next.flutterwave) },
        ...auditContextFor(actor),
      },
      tx,
    );
  });

  const keysChanged = (['paystack', 'flutterwave'] as const).filter(
    (name) =>
      data[name].removeKeys ||
      Boolean(data[name].secretKey) ||
      (name === 'flutterwave' && Boolean(data.flutterwave.secretHash)),
  );
  if (keysChanged.length > 0) {
    await alertSecurityEvent(actor, {
      title: 'online payment keys changed',
      detail: `The ${keysChanged.map((name) => PROVIDER_LABEL[name]).join(' and ')} keys were changed or removed. If you did not expect this, sign in, check Online payments and the audit log, and change the keys in the provider's dashboard.`,
    });
  }
  return getPaymentSettingsView(actor);
};
