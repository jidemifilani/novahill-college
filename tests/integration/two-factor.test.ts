import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppError } from '@/lib/api/errors';
import { openSecret } from '@/lib/auth/secret-box';
import { totpAt } from '@/lib/auth/totp';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { authenticateStaff, verifyStaffMfa } from '@/server/auth-service';
import { MFA_SEED } from '@/server/mfa-constants';
import { beginMfaSetup, confirmMfaSetup, resetUserMfa } from '@/server/mfa-service';

import { PASSWORD, context, createStaff, resetDatabase } from './helpers';

const sent: { to: string; subject: string; text: string }[] = [];
vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async (message: { to: string; subject: string; text: string }) => {
    sent.push(message);
  },
}));

/** Reads the seed the way an authenticator app would after scanning the QR code. */
const seedOf = async (userId: string, field: 'mfaSecret' | 'mfaPendingSecret') => {
  const row = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const sealed = row[field];
  if (!sealed) throw new Error(`no ${field}`);
  return openSecret(sealed, serverEnv.AUTH_SECRET, MFA_SEED) as string;
};

const enrol = async (roleKey = 'principal', email = 'head@school.test') => {
  const { user, actor } = await createStaff(roleKey, { email });
  const setup = await beginMfaSetup(actor);
  expect(setup.qrDataUri).toMatch(/^data:image\/svg\+xml;base64,/);
  const seed = await seedOf(user.id, 'mfaPendingSecret');
  // A code from the previous step, so the sign-in below can use the current one.
  const earlier = totpAt(seed, new Date(Date.now() - 30_000));
  const { recoveryCodes } = await confirmMfaSetup(actor, { code: earlier });
  return { user, actor, seed, recoveryCodes };
};

const challengeFor = async (email: string) => {
  const result = await authenticateStaff({ email, password: PASSWORD }, context());
  if (result.kind !== 'mfa') throw new Error('expected a two-factor challenge');
  return result.challenge.token;
};

describe('two-factor sign-in (recommendation 16)', () => {
  beforeEach(async () => {
    await resetDatabase();
    sent.length = 0;
  });

  it('turns on with a code and hands out ten recovery codes', async () => {
    const { user, recoveryCodes } = await enrol();
    expect(recoveryCodes).toHaveLength(10);
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(row.mfaEnabledAt).not.toBeNull();
    expect(row.mfaPendingSecret).toBeNull();
    expect(row.mfaRecoveryCodes).toHaveLength(10);
    // Only keyed hashes are stored, never the codes.
    expect(row.mfaRecoveryCodes.some((hash) => recoveryCodes.includes(hash))).toBe(false);
    expect(await db.auditLog.count({ where: { action: 'MFA_ENABLED' } })).toBe(1);
  });

  it('gives a challenge instead of a session after the password', async () => {
    const { user } = await enrol();
    const token = await challengeFor('head@school.test');
    expect(token.length).toBeGreaterThan(30);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);
  });

  it('signs in with the current code and refuses the same code again', async () => {
    const { user, seed } = await enrol();
    const code = totpAt(seed);
    const result = await verifyStaffMfa(
      await challengeFor('head@school.test'),
      { code },
      context(),
    );
    expect(result.userId).toBe(user.id);
    expect(await db.session.count({ where: { userId: user.id } })).toBe(1);
    expect(await db.mfaChallenge.count()).toBe(0);

    const second = await challengeFor('head@school.test');
    await expect(verifyStaffMfa(second, { code }, context())).rejects.toBeInstanceOf(AppError);
  });

  it('accepts each recovery code once and tells the owner', async () => {
    const { recoveryCodes } = await enrol();
    const code = recoveryCodes[0] as string;
    await verifyStaffMfa(
      await challengeFor('head@school.test'),
      { code: code.toLowerCase() },
      context(),
    );
    expect(sent.some((message) => /recovery code was used/.test(message.text))).toBe(true);
    await expect(
      verifyStaffMfa(await challengeFor('head@school.test'), { code }, context()),
    ).rejects.toBeInstanceOf(AppError);
    expect(await db.auditLog.count({ where: { action: 'RECOVERY_CODE_USED' } })).toBe(1);
  });

  it('ends the challenge after five wrong codes and warns the owner', async () => {
    await enrol();
    const token = await challengeFor('head@school.test');
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      await expect(verifyStaffMfa(token, { code: '000000' }, context())).rejects.toThrow(
        /did not work/,
      );
    }
    await expect(verifyStaffMfa(token, { code: '000000' }, context())).rejects.toBeInstanceOf(
      AppError,
    );
    expect(await db.mfaChallenge.count()).toBe(0);
    expect(sent.some((message) => /wrong five times/.test(message.text))).toBe(true);
  });

  it('refuses a challenge without its cookie', async () => {
    await expect(verifyStaffMfa(null, { code: '123456' }, context())).rejects.toThrow(/timed out/);
  });

  it('lets an administrator clear it for a lost phone, but not for a senior colleague', async () => {
    const { user: teacher } = await enrol('teacher', 'teacher@school.test');
    const { actor: principal } = await createStaff('principal');
    await resetUserMfa(principal, teacher.id);
    const row = await db.user.findUniqueOrThrow({ where: { id: teacher.id } });
    expect(row.mfaEnabledAt).toBeNull();
    expect(row.mfaRecoveryCodes).toEqual([]);
    expect(await db.auditLog.count({ where: { action: 'MFA_RESET' } })).toBe(1);

    const { user: root } = await enrol('super_admin', 'root@school.test');
    await expect(resetUserMfa(principal, root.id)).rejects.toThrow(/outranks/);
  });
});
