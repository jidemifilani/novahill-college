import { beforeEach, describe, expect, it, vi } from 'vitest';

import { RateLimitError, UnauthenticatedError, BadRequestError } from '@/lib/api/errors';
import { verifyPassword } from '@/lib/auth/password';
import { db } from '@/lib/db';
import {
  authenticateStaff,
  authenticateStudent,
  requestPasswordReset,
  resetPassword,
} from '@/server/auth-service';

import { PASSWORD, context, createAcademics, createStaff, resetDatabase } from './helpers';

// Capture outgoing mail so the reset link can be read back.
const sent: { to: string; text: string }[] = [];
vi.mock('@/lib/mailer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/mailer')>();
  return {
    ...actual,
    sendMail: async (message: { to: string; text: string }) => {
      sent.push(message);
    },
  };
});

const tokenFrom = (text: string) => decodeURIComponent(/token=([^\s]+)/.exec(text)?.[1] ?? '');

describe('staff sign-in and lockout', () => {
  beforeEach(async () => {
    await resetDatabase();
    sent.length = 0;
  });

  it('signs in with the right password and records it in the audit log', async () => {
    const { user } = await createStaff('teacher', { email: 'teacher@school.test' });
    const result = await authenticateStaff(
      { email: 'TEACHER@school.test', password: PASSWORD },
      context(),
    );
    expect(result.userId).toBe(user.id);
    if (result.kind !== 'session') throw new Error('expected a session');
    expect(result.session.token.length).toBeGreaterThan(30);
    const stored = await db.session.findFirstOrThrow({ where: { userId: user.id } });
    expect(stored.tokenHash).not.toContain(result.session.token);
    expect(await db.auditLog.count({ where: { action: 'LOGIN', actorUserId: user.id } })).toBe(1);
  });

  it('locks the account after 5 failed attempts, then refuses even the right password', async () => {
    const { user } = await createStaff('teacher', { email: 'locked@school.test' });
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      await expect(
        authenticateStaff({ email: 'locked@school.test', password: 'wrong-password-1' }, context()),
      ).rejects.toBeInstanceOf(UnauthenticatedError);
    }
    await expect(
      authenticateStaff({ email: 'locked@school.test', password: 'wrong-password-1' }, context()),
    ).rejects.toBeInstanceOf(RateLimitError);
    await expect(
      authenticateStaff({ email: 'locked@school.test', password: PASSWORD }, context()),
    ).rejects.toBeInstanceOf(RateLimitError);
    const locked = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(locked.lockedUntil?.getTime()).toBeGreaterThan(Date.now());
    expect(await db.auditLog.count({ where: { action: 'LOCKED_OUT', actorUserId: user.id } })).toBe(
      1,
    );
  });

  it('gives an unknown address exactly the same messages, so lockout cannot reveal who has an account', async () => {
    await createStaff('teacher', { email: 'real@school.test' });
    const messages = async (email: string) => {
      const out: string[] = [];
      for (let attempt = 1; attempt <= 6; attempt += 1) {
        try {
          await authenticateStaff(
            { email, password: 'wrong-password-1' },
            context(`198.51.100.${attempt}`),
          );
        } catch (error) {
          out.push((error as Error).message.replace(/\d+ minute/, 'N minute'));
        }
      }
      return out;
    };
    expect(await messages('nobody@school.test')).toEqual(await messages('real@school.test'));
  });

  it('applies the same lockout to students', async () => {
    const { ada } = await createAcademics();
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await authenticateStudent(
        { admissionNumber: ada.admissionNumber, password: 'nope-nope-1' },
        context(),
      ).catch(() => undefined);
    }
    await expect(
      authenticateStudent({ admissionNumber: ada.admissionNumber, password: PASSWORD }, context()),
    ).rejects.toBeInstanceOf(RateLimitError);
  });
});

describe('password reset', () => {
  beforeEach(async () => {
    await resetDatabase();
    sent.length = 0;
  });

  it('emails a single-use link that sets a new password and signs out every session', async () => {
    const { user } = await createStaff('principal', { email: 'head@school.test' });
    await authenticateStaff({ email: 'head@school.test', password: PASSWORD }, context());
    await requestPasswordReset('head@school.test', context());
    expect(sent).toHaveLength(1);
    const token = tokenFrom(sent[0]?.text ?? '');

    await resetPassword({ token, password: 'mango-harmattan-77' }, context());
    const updated = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(await verifyPassword('mango-harmattan-77', updated.passwordHash ?? '')).toBe(true);
    expect(await db.session.count({ where: { userId: user.id, revokedAt: null } })).toBe(0);

    await expect(
      resetPassword({ token, password: 'another-good-one-88' }, context()),
    ).rejects.toBeInstanceOf(BadRequestError);
  });

  it('voids an older link when a newer one is requested', async () => {
    await createStaff('principal', { email: 'head2@school.test' });
    await requestPasswordReset('head2@school.test', context('192.0.2.1'));
    await requestPasswordReset('head2@school.test', context('192.0.2.2'));
    const [first, second] = sent.map((message) => tokenFrom(message.text));
    await expect(
      resetPassword({ token: first ?? '', password: 'mango-harmattan-77' }, context()),
    ).rejects.toBeInstanceOf(BadRequestError);
    await resetPassword({ token: second ?? '', password: 'mango-harmattan-77' }, context());
  });

  it('says nothing about unknown addresses', async () => {
    await expect(requestPasswordReset('ghost@school.test', context())).resolves.toBeUndefined();
    expect(sent).toHaveLength(0);
  });
});
