import 'server-only';

import QRCode from 'qrcode';
import { z } from 'zod';

import {
  ForbiddenError,
  NotFoundError,
  PreconditionFailedError,
  ValidationError,
} from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { verifyPassword } from '@/lib/auth/password';
import {
  generateRecoveryCodes,
  keyedHash,
  normaliseRecoveryCode,
  openSecret,
  sealSecret,
} from '@/lib/auth/secret-box';
import { generateTotpSecret, otpauthUri, verifyTotp } from '@/lib/auth/totp';
import { db } from '@/lib/db';
import { isMfaRequired } from '@/lib/auth/mfa-policy';
import { serverEnv } from '@/lib/env';
import { assertCan, assertCanActOnLevel } from '@/lib/rbac/guard';

import { MFA_RECOVERY, MFA_SEED } from './mfa-constants';
import { alertSecurityEvent } from './security-alerts';
import { getSchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Two-factor sign-in for staff (recommendation 16): set-up, recovery codes,
 * switching it off and an administrator reset for lost phones. The sign-in
 * challenge itself lives in auth-service.ts.
 */

const seal = (seed: string) => sealSecret(seed, serverEnv.AUTH_SECRET, MFA_SEED);
const open = (sealed: string | null) =>
  sealed ? openSecret(sealed, serverEnv.AUTH_SECRET, MFA_SEED) : null;
const hashRecovery = (code: string) =>
  keyedHash(normaliseRecoveryCode(code), serverEnv.AUTH_SECRET, MFA_RECOVERY);

const codeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{3}\s?\d{3}$/, 'Enter the 6-digit code from your authenticator app.'),
});

const wrongCode = () =>
  new ValidationError([
    {
      path: 'code',
      message:
        'That code did not match. Use the newest code, and check that the time on your phone is set automatically.',
    },
  ]);

export type MfaStatus = {
  enabled: boolean;
  enabledAt: Date | null;
  recoveryCodesLeft: number;
  required: boolean;
  setupPending: boolean;
};

export const getMfaStatus = async (actor: ServiceActor): Promise<MfaStatus> => {
  const user = await db.user.findUniqueOrThrow({
    where: { id: actor.id },
    select: { mfaEnabledAt: true, mfaRecoveryCodes: true, mfaPendingSecret: true },
  });
  return {
    enabled: user.mfaEnabledAt !== null,
    enabledAt: user.mfaEnabledAt,
    recoveryCodesLeft: user.mfaRecoveryCodes.length,
    required: isMfaRequired(actor.level),
    setupPending: user.mfaPendingSecret !== null,
  };
};

/**
 * Step 1: a new seed, kept as "pending" until a code proves the phone has it.
 * An existing authenticator keeps working until the new one is confirmed.
 */
export const beginMfaSetup = async (actor: ServiceActor) => {
  const seed = generateTotpSecret();
  await db.user.update({ where: { id: actor.id }, data: { mfaPendingSecret: seal(seed) } });
  const school = await getSchoolProfile();
  const uri = otpauthUri(seed, actor.label, school.shortName || school.schoolName);
  const svg = await QRCode.toString(uri, {
    type: 'svg',
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#ffffff' },
  });
  return {
    // Grouped in fours so it can be typed into an app by hand.
    secret: seed.match(/.{1,4}/g)?.join(' ') ?? seed,
    qrDataUri: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`,
  };
};

const issueRecoveryCodes = () => {
  const codes = generateRecoveryCodes(10);
  return { codes, hashes: codes.map(hashRecovery) };
};

/** Step 2: the first code turns it on and returns ten recovery codes, shown once. */
export const confirmMfaSetup = async (actor: ServiceActor, input: unknown) => {
  const { code } = parseWith(codeSchema, input);
  const user = await db.user.findUniqueOrThrow({
    where: { id: actor.id },
    select: { mfaPendingSecret: true, mfaEnabledAt: true },
  });
  const seed = open(user.mfaPendingSecret);
  if (!seed) {
    throw new PreconditionFailedError('Start the set-up again: the QR code has expired.');
  }
  const step = verifyTotp(seed, code);
  if (step === null) throw wrongCode();

  const { codes, hashes } = issueRecoveryCodes();
  const replacing = user.mfaEnabledAt !== null;
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: actor.id },
      data: {
        mfaSecret: user.mfaPendingSecret,
        mfaPendingSecret: null,
        mfaEnabledAt: new Date(),
        mfaLastUsedStep: step,
        mfaRecoveryCodes: hashes,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'MFA_ENABLED',
        entityType: 'User',
        entityId: actor.id,
        entityLabel: actor.label,
        after: { replacedAuthenticator: replacing },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
  await alertSecurityEvent(actor, {
    title: `two-factor sign-in ${replacing ? 'moved to a new phone' : 'turned on'} for ${actor.label}`,
    detail: `${actor.label} ${replacing ? 'replaced their authenticator app' : 'turned on two-factor sign-in'}.`,
  });
  return { recoveryCodes: codes };
};

/** New recovery codes; the old ones stop working. Needs a current code. */
export const regenerateRecoveryCodes = async (actor: ServiceActor, input: unknown) => {
  const { code } = parseWith(codeSchema, input);
  const user = await db.user.findUniqueOrThrow({
    where: { id: actor.id },
    select: { mfaSecret: true, mfaLastUsedStep: true },
  });
  const seed = open(user.mfaSecret);
  if (!seed) throw new PreconditionFailedError('Two-factor sign-in is not turned on.');
  const step = verifyTotp(seed, code, { lastUsedStep: user.mfaLastUsedStep });
  if (step === null) throw wrongCode();
  const { codes, hashes } = issueRecoveryCodes();
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: actor.id },
      data: { mfaRecoveryCodes: hashes, mfaLastUsedStep: step },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'MFA_ENABLED',
        entityType: 'User',
        entityId: actor.id,
        entityLabel: actor.label,
        after: { recoveryCodesRegenerated: true },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
  return { recoveryCodes: codes };
};

const disableSchema = z.object({
  password: z.string().min(1, 'Enter your password.').max(200),
  code: codeSchema.shape.code,
});

/** Off switch for people whose role does not require it. Needs password and code. */
export const disableMfa = async (actor: ServiceActor, input: unknown) => {
  const data = parseWith(disableSchema, input);
  if (isMfaRequired(actor.level)) {
    throw new ForbiddenError(
      'Your role requires two-factor sign-in, so it cannot be turned off. To use a new phone, choose "Move to a new phone" instead.',
    );
  }
  const user = await db.user.findUniqueOrThrow({
    where: { id: actor.id },
    select: { passwordHash: true, mfaSecret: true, mfaLastUsedStep: true },
  });
  const seed = open(user.mfaSecret);
  if (!seed) throw new PreconditionFailedError('Two-factor sign-in is already off.');
  const passwordOk = user.passwordHash
    ? await verifyPassword(data.password, user.passwordHash)
    : false;
  if (!passwordOk) {
    throw new ValidationError([{ path: 'password', message: 'That password is not right.' }]);
  }
  if (verifyTotp(seed, data.code, { lastUsedStep: user.mfaLastUsedStep }) === null)
    throw wrongCode();

  await clearMfa(actor.id);
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'MFA_DISABLED',
    entityType: 'User',
    entityId: actor.id,
    entityLabel: actor.label,
    ...auditContextFor(actor),
  });
  await alertSecurityEvent(actor, {
    title: `two-factor sign-in turned off for ${actor.label}`,
    detail: `${actor.label} turned off two-factor sign-in on their own account.`,
  });
};

const clearMfa = (userId: string) =>
  db.user.update({
    where: { id: userId },
    data: {
      mfaSecret: null,
      mfaPendingSecret: null,
      mfaEnabledAt: null,
      mfaLastUsedStep: null,
      mfaRecoveryCodes: [],
    },
  });

/**
 * For a lost phone with no recovery codes left: an administrator clears it,
 * and the person sets it up again at their next sign-in.
 */
export const resetUserMfa = async (actor: ServiceActor, userId: string) => {
  assertCan(actor, 'user.reset_mfa');
  const target = await db.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: {
      id: true,
      email: true,
      mfaEnabledAt: true,
      roles: { select: { role: { select: { level: true, deletedAt: true } } } },
    },
  });
  if (!target) throw new NotFoundError('Staff member');
  if (target.id === actor.id) {
    throw new ForbiddenError('Use My account to change your own two-factor sign-in.');
  }
  const levels = target.roles
    .filter((entry) => entry.role.deletedAt === null)
    .map((entry) => entry.role.level);
  assertCanActOnLevel(actor, levels.length ? Math.min(...levels) : 1000);

  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: target.id },
      data: {
        mfaSecret: null,
        mfaPendingSecret: null,
        mfaEnabledAt: null,
        mfaLastUsedStep: null,
        mfaRecoveryCodes: [],
      },
    });
    await tx.mfaChallenge.deleteMany({ where: { userId: target.id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'MFA_RESET',
        entityType: 'User',
        entityId: target.id,
        entityLabel: target.email,
        before: { enabled: target.mfaEnabledAt !== null },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
  await alertSecurityEvent(actor, {
    title: `two-factor sign-in reset for ${target.email}`,
    detail: `${actor.label} cleared two-factor sign-in for ${target.email}. They will set it up again at their next sign-in.`,
  });
};
