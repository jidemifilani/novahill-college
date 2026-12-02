import 'server-only';

import {
  BadRequestError,
  ForbiddenError,
  RateLimitError,
  UnauthenticatedError,
  ValidationError,
} from '@/lib/api/errors';
import { recordAudit } from '@/lib/audit';
import {
  burnPasswordComparison,
  checkPasswordPolicy,
  hashPassword,
  verifyPassword,
} from '@/lib/auth/password';
import { issueResetToken, verifyResetToken } from '@/lib/auth/reset-token';
import { keyedHash, normaliseRecoveryCode, openSecret } from '@/lib/auth/secret-box';
import { generateToken, hashToken } from '@/lib/auth/tokens';
import { verifyTotp } from '@/lib/auth/totp';
import {
  createSession,
  revokeAllSessions,
  revokeSessionByToken,
  type CreatedSession,
  type RequestContext,
} from '@/lib/auth/session';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { passwordResetEmail, sendMail } from '@/lib/mailer';
import {
  consumeRateLimit,
  enforceRateLimit,
  peekRateLimit,
  resetRateLimit,
} from '@/lib/rate-limit';
import { normalizeEmail } from '@/lib/utils';
import { SessionScope, StudentStatus, UserStatus } from '@/generated/prisma/enums';

import { MFA_RECOVERY, MFA_SEED } from './mfa-constants';
import { getSchoolProfile } from './settings-service';

/**
 * Sign-in, lockout and password flows for both staff and students.
 *
 * - Failure messages never distinguish "no such account" from "wrong password",
 *   and an unknown account still pays for a bcrypt comparison, so neither the
 *   message nor the timing reveals who has an account.
 * - Lockout (CLAUDE.md: after 5 failed attempts, time-boxed, generic message)
 *   counts failures per identifier in `rate_limit_counters`. Unknown
 *   identifiers are counted too, so the lockout message itself cannot be used
 *   to discover which accounts exist.
 * - Separate per-identifier and per-IP throttles sit in front of all of it.
 */

export const GENERIC_LOGIN_FAILURE =
  'Those sign-in details do not match our records. Check them and try again.';

const lockoutMessage = (retryAfterSeconds: number): string => {
  const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
  return `Too many unsuccessful sign-in attempts. For your security, sign-in is paused for about ${minutes} minute(s). You can try again after that, or ask the school office to unlock it sooner.`;
};

const lockoutId = (scope: SessionScope, identifier: string) =>
  `${scope.toLowerCase()}:${identifier}`;

const assertNotLockedOut = async (scope: SessionScope, identifier: string): Promise<void> => {
  const state = await peekRateLimit('login-fail', lockoutId(scope, identifier));
  if (!state.allowed) throw new RateLimitError(state.retryAfter, lockoutMessage(state.retryAfter));
};

/** Records one failure. Returns the seconds until unlock once the limit is hit. */
const registerFailure = async (scope: SessionScope, identifier: string): Promise<number | null> => {
  const result = await consumeRateLimit('login-fail', lockoutId(scope, identifier));
  return result.count >= result.limit ? result.retryAfter || serverEnv.LOGIN_LOCKOUT_SECONDS : null;
};

/** For single sign-on: the same lockout as the password form. */
export const assertStaffNotLockedOut = (email: string) =>
  assertNotLockedOut(SessionScope.STAFF, email);

export const clearLockout = async (scope: SessionScope, identifier: string): Promise<void> => {
  await resetRateLimit('login-fail', lockoutId(scope, identifier));
};

/** Compares against the stored hash, or burns the same time when there is none. */
const checkCredential = async (
  password: string,
  passwordHash: string | null | undefined,
): Promise<boolean> => {
  if (!passwordHash) {
    await burnPasswordComparison(password);
    return false;
  }
  return verifyPassword(password, passwordHash);
};

const recordAttempt = async (
  identifier: string,
  scope: SessionScope,
  successful: boolean,
  reason: string | null,
  context: RequestContext,
): Promise<void> => {
  await db.loginAttempt
    .create({
      data: {
        identifier: identifier.slice(0, 255),
        scope,
        successful,
        reason,
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent?.slice(0, 512) ?? null,
      },
    })
    .catch((error: unknown) => logger.warn('Failed to record login attempt', { error }));
};

// ── Staff ───────────────────────────────────────────────────────────────────

export type StaffSessionResult = {
  kind: 'session';
  userId: string;
  mustChangePassword: boolean;
  session: CreatedSession;
  nextPath?: string | null;
};

export type StaffMfaResult = {
  kind: 'mfa';
  userId: string;
  challenge: { token: string; expiresAt: Date };
};

export type StaffLoginResult = StaffSessionResult | StaffMfaResult;

export type StaffSignInMethod = 'password' | 'google' | 'microsoft';

/**
 * The last step of every staff sign-in: password, two-factor or single
 * sign-on. Creates the session, clears failure counters and writes the trail.
 */
export const finishStaffSignIn = async (
  user: { id: string; email: string; status: UserStatus; mustChangePassword: boolean },
  context: RequestContext,
  method: StaffSignInMethod,
  extra: { mfa?: 'totp' | 'recovery'; nextPath?: string | null } = {},
): Promise<StaffSessionResult> => {
  const scope = SessionScope.STAFF;
  const session = await createSession({ scope: 'STAFF', userId: user.id }, context);
  await db.user.update({
    where: { id: user.id },
    data: {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      lastLoginIp: context.ipAddress ?? null,
      ...(user.status === UserStatus.INVITED ? { status: UserStatus.ACTIVE } : {}),
    },
  });
  await Promise.all([
    resetRateLimit('staff-login', user.email),
    clearLockout(scope, user.email),
    recordAttempt(user.email, scope, true, method === 'password' ? null : method, context),
    recordAudit({
      actor: { userId: user.id, label: user.email, type: 'USER' },
      action: method === 'password' ? 'LOGIN' : 'SSO_LOGIN',
      entityType: 'User',
      entityId: user.id,
      entityLabel: user.email,
      after: { method, ...(extra.mfa ? { secondFactor: extra.mfa } : {}) },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    }),
  ]);
  return {
    kind: 'session',
    userId: user.id,
    mustChangePassword: user.mustChangePassword,
    session,
    nextPath: extra.nextPath ?? null,
  };
};

/**
 * After the first factor: staff with two-factor sign-in get a short-lived
 * challenge instead of a session; everyone else is signed in.
 */
export const continueStaffSignIn = async (
  user: {
    id: string;
    email: string;
    status: UserStatus;
    mustChangePassword: boolean;
    mfaEnabledAt: Date | null;
  },
  context: RequestContext,
  method: StaffSignInMethod,
  nextPath?: string | null,
): Promise<StaffLoginResult> => {
  if (user.mfaEnabledAt) {
    const challenge = await createMfaChallenge(user.id, method, nextPath ?? null, context);
    await recordAttempt(user.email, SessionScope.STAFF, false, 'mfa_pending', context);
    return { kind: 'mfa', userId: user.id, challenge };
  }
  return finishStaffSignIn(user, context, method, { nextPath: nextPath ?? null });
};

export const authenticateStaff = async (
  input: { email: string; password: string; next?: string | undefined },
  context: RequestContext,
): Promise<StaffLoginResult> => {
  const email = normalizeEmail(input.email);
  const scope = SessionScope.STAFF;

  await enforceRateLimit('staff-login', email);
  if (context.ipAddress) await enforceRateLimit('login-ip', context.ipAddress);
  await assertNotLockedOut(scope, email);

  const user = await db.user.findFirst({
    where: { email, deletedAt: null },
    select: {
      id: true,
      email: true,
      status: true,
      passwordHash: true,
      mustChangePassword: true,
      lockedUntil: true,
      mfaEnabledAt: true,
    },
  });

  if (user?.lockedUntil && user.lockedUntil > new Date()) {
    await recordAttempt(email, scope, false, 'locked', context);
    throw new RateLimitError(
      Math.ceil((user.lockedUntil.getTime() - Date.now()) / 1000),
      lockoutMessage((user.lockedUntil.getTime() - Date.now()) / 1000),
    );
  }

  const passwordMatches = await checkCredential(input.password, user?.passwordHash);

  if (!user || !passwordMatches) {
    const lockedFor = await registerFailure(scope, email);
    await recordAttempt(email, scope, false, user ? 'bad_password' : 'unknown_account', context);

    if (user) {
      await db.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: { increment: 1 },
          ...(lockedFor ? { lockedUntil: new Date(Date.now() + lockedFor * 1000) } : {}),
        },
      });
      await recordAudit({
        actor: { userId: user.id, label: user.email, type: 'USER' },
        action: lockedFor ? 'LOCKED_OUT' : 'LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        entityLabel: user.email,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
    }

    if (lockedFor) throw new RateLimitError(lockedFor, lockoutMessage(lockedFor));
    throw new UnauthenticatedError(GENERIC_LOGIN_FAILURE);
  }

  if (user.status === UserStatus.SUSPENDED) {
    await recordAttempt(email, scope, false, 'suspended', context);
    throw new ForbiddenError(
      'This staff account is suspended. Please speak to the school administrator.',
    );
  }

  return continueStaffSignIn(user, context, 'password', input.next ?? null);
};

// ── Staff: two-factor challenge ─────────────────────────────────────────────

const MFA_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const MFA_MAX_ATTEMPTS = 5;

const createMfaChallenge = async (
  userId: string,
  method: StaffSignInMethod,
  nextPath: string | null,
  context: RequestContext,
) => {
  const token = generateToken(32);
  const expiresAt = new Date(Date.now() + MFA_CHALLENGE_TTL_MS);
  // One open challenge per person: a new sign-in replaces any older one.
  await db.mfaChallenge.deleteMany({ where: { userId } });
  await db.mfaChallenge.create({
    data: {
      tokenHash: hashToken(token),
      userId,
      method,
      nextPath: nextPath?.slice(0, 500) ?? null,
      ipAddress: context.ipAddress ?? null,
      expiresAt,
    },
  });
  return { token, expiresAt };
};

const MFA_TIMED_OUT =
  'Your sign-in timed out before the code was entered. Enter your email and password again.';
const MFA_WRONG_CODE =
  'That code did not work. Use the newest code from your authenticator app, and check that the time on your phone is set automatically.';

export const verifyStaffMfa = async (
  token: string | null,
  input: { code: string },
  context: RequestContext,
): Promise<StaffSessionResult> => {
  if (!token) throw new UnauthenticatedError(MFA_TIMED_OUT);
  const challenge = await db.mfaChallenge.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          status: true,
          deletedAt: true,
          mustChangePassword: true,
          mfaSecret: true,
          mfaLastUsedStep: true,
          mfaRecoveryCodes: true,
        },
      },
    },
  });
  if (!challenge || challenge.expiresAt <= new Date()) {
    if (challenge) await db.mfaChallenge.delete({ where: { id: challenge.id } }).catch(() => null);
    throw new UnauthenticatedError(MFA_TIMED_OUT);
  }
  const { user } = challenge;
  if (user.deletedAt || user.status === UserStatus.SUSPENDED || !user.mfaSecret) {
    await db.mfaChallenge.delete({ where: { id: challenge.id } }).catch(() => null);
    throw new UnauthenticatedError(GENERIC_LOGIN_FAILURE);
  }
  await enforceRateLimit('mfa-verify', user.id);
  await assertNotLockedOut(SessionScope.STAFF, user.email);

  const outcome = checkSecondFactor(user, input.code);
  if (!outcome) {
    const attempts = challenge.attempts + 1;
    const exhausted = attempts >= MFA_MAX_ATTEMPTS;
    if (exhausted) await db.mfaChallenge.delete({ where: { id: challenge.id } });
    else await db.mfaChallenge.update({ where: { id: challenge.id }, data: { attempts } });
    const lockedFor = await registerFailure(SessionScope.STAFF, user.email);
    await recordAttempt(user.email, SessionScope.STAFF, false, 'bad_mfa_code', context);
    await recordAudit({
      actor: { userId: user.id, label: user.email, type: 'USER' },
      action: lockedFor ? 'LOCKED_OUT' : 'LOGIN_FAILED',
      entityType: 'User',
      entityId: user.id,
      entityLabel: user.email,
      after: { reason: 'two-factor code rejected', attempts },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    if (exhausted) {
      await alertAccountOwner(
        user.email,
        'Your password was entered correctly, but the two-factor code was wrong five times, so that sign-in was stopped. If this was not you, change your password now and tell the school administrator.',
        context,
      );
    }
    if (lockedFor) throw new RateLimitError(lockedFor, lockoutMessage(lockedFor));
    throw new UnauthenticatedError(exhausted ? MFA_TIMED_OUT : MFA_WRONG_CODE);
  }

  // Spend the code atomically: a replay inside the same 30 seconds, or a
  // recovery code used twice in parallel, finds nothing left to update.
  const spent =
    outcome.kind === 'totp'
      ? await db.user.updateMany({
          where: {
            id: user.id,
            OR: [{ mfaLastUsedStep: null }, { mfaLastUsedStep: { lt: outcome.step } }],
          },
          data: { mfaLastUsedStep: outcome.step },
        })
      : await db.user.updateMany({
          where: { id: user.id, mfaRecoveryCodes: { has: outcome.hash } },
          data: {
            mfaRecoveryCodes: user.mfaRecoveryCodes.filter((hash) => hash !== outcome.hash),
          },
        });
  if (spent.count !== 1) throw new UnauthenticatedError(MFA_WRONG_CODE);
  await db.mfaChallenge.delete({ where: { id: challenge.id } });

  if (outcome.kind === 'recovery') {
    await recordAudit({
      actor: { userId: user.id, label: user.email, type: 'USER' },
      action: 'RECOVERY_CODE_USED',
      entityType: 'User',
      entityId: user.id,
      entityLabel: user.email,
      after: { remaining: user.mfaRecoveryCodes.length - 1 },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
    await alertAccountOwner(
      user.email,
      `A recovery code was used to sign in to your account. You have ${user.mfaRecoveryCodes.length - 1} left. If you have lost your phone, set up two-factor sign-in again from My account.`,
      context,
    );
  }

  const method: StaffSignInMethod =
    challenge.method === 'google' || challenge.method === 'microsoft'
      ? challenge.method
      : 'password';
  return finishStaffSignIn(user, context, method, {
    mfa: outcome.kind,
    nextPath: challenge.nextPath,
  });
};

type SecondFactor = { kind: 'totp'; step: number } | { kind: 'recovery'; hash: string };

const checkSecondFactor = (
  user: { mfaSecret: string | null; mfaLastUsedStep: number | null; mfaRecoveryCodes: string[] },
  code: string,
): SecondFactor | null => {
  const clean = code.replace(/\s/g, '');
  if (/^\d{6}$/.test(clean)) {
    const seed = user.mfaSecret
      ? openSecret(user.mfaSecret, serverEnv.AUTH_SECRET, MFA_SEED)
      : null;
    if (!seed) return null;
    const step = verifyTotp(seed, clean, { lastUsedStep: user.mfaLastUsedStep });
    return step === null ? null : { kind: 'totp', step };
  }
  const normalised = normaliseRecoveryCode(clean);
  if (normalised.length !== 10) return null;
  const hash = keyedHash(normalised, serverEnv.AUTH_SECRET, MFA_RECOVERY);
  return user.mfaRecoveryCodes.includes(hash) ? { kind: 'recovery', hash } : null;
};

/** Tells the account owner about something unusual on their account. */
const alertAccountOwner = async (email: string, text: string, context: RequestContext) => {
  await sendMail({
    to: email,
    subject: 'Security notice for your staff account',
    text: `${text}\n\nRequest from ${context.ipAddress ?? 'an unknown address'}.`,
  });
};

// ── Students ────────────────────────────────────────────────────────────────

export type StudentLoginResult = {
  studentId: string;
  mustChangePassword: boolean;
  session: CreatedSession;
};

export const authenticateStudent = async (
  input: { admissionNumber: string; password: string },
  context: RequestContext,
): Promise<StudentLoginResult> => {
  const admissionNumber = input.admissionNumber.trim().toUpperCase();
  const scope = SessionScope.STUDENT;

  await enforceRateLimit('student-login', admissionNumber);
  if (context.ipAddress) await enforceRateLimit('login-ip', context.ipAddress);
  await assertNotLockedOut(scope, admissionNumber);

  const student = await db.student.findFirst({
    where: { admissionNumber, deletedAt: null },
    select: {
      id: true,
      admissionNumber: true,
      status: true,
      passwordHash: true,
      mustChangePassword: true,
      lockedUntil: true,
    },
  });

  if (student?.lockedUntil && student.lockedUntil > new Date()) {
    const seconds = (student.lockedUntil.getTime() - Date.now()) / 1000;
    throw new RateLimitError(Math.ceil(seconds), lockoutMessage(seconds));
  }

  const passwordMatches = await checkCredential(input.password, student?.passwordHash);

  if (!student || !passwordMatches) {
    const lockedFor = await registerFailure(scope, admissionNumber);
    await recordAttempt(
      admissionNumber,
      scope,
      false,
      student ? 'bad_password' : 'unknown_account',
      context,
    );
    if (student) {
      await db.student.update({
        where: { id: student.id },
        data: {
          failedLoginCount: { increment: 1 },
          ...(lockedFor ? { lockedUntil: new Date(Date.now() + lockedFor * 1000) } : {}),
        },
      });
      await recordAudit({
        actor: { userId: null, label: student.admissionNumber, type: 'STUDENT' },
        action: lockedFor ? 'LOCKED_OUT' : 'LOGIN_FAILED',
        entityType: 'Student',
        entityId: student.id,
        entityLabel: student.admissionNumber,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
    }
    if (lockedFor) throw new RateLimitError(lockedFor, lockoutMessage(lockedFor));
    throw new UnauthenticatedError(GENERIC_LOGIN_FAILURE);
  }

  if (student.status !== StudentStatus.ACTIVE) {
    await recordAttempt(admissionNumber, scope, false, 'inactive', context);
    throw new ForbiddenError(
      'This portal account is not active. Please contact the school office.',
    );
  }

  const session = await createSession({ scope: 'STUDENT', studentId: student.id }, context);
  await db.student.update({
    where: { id: student.id },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
  });
  await Promise.all([
    resetRateLimit('student-login', admissionNumber),
    clearLockout(scope, admissionNumber),
    recordAttempt(admissionNumber, scope, true, null, context),
    recordAudit({
      actor: { userId: null, label: student.admissionNumber, type: 'STUDENT' },
      action: 'LOGIN',
      entityType: 'Student',
      entityId: student.id,
      entityLabel: student.admissionNumber,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    }),
  ]);

  return { studentId: student.id, mustChangePassword: student.mustChangePassword, session };
};

// ── Sign out ────────────────────────────────────────────────────────────────

export const signOut = async (
  token: string | null,
  actor: {
    userId: string | null;
    label: string;
    type: 'USER' | 'STUDENT' | 'PARENT';
    entityId: string;
  } | null,
  context: RequestContext,
): Promise<void> => {
  if (token) await revokeSessionByToken(token, 'Signed out');
  if (actor) {
    await recordAudit({
      actor: { userId: actor.userId, label: actor.label, type: actor.type },
      action: 'LOGOUT',
      entityType: actor.type === 'USER' ? 'User' : actor.type === 'PARENT' ? 'Guardian' : 'Student',
      entityId: actor.entityId,
      entityLabel: actor.label,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    });
  }
};

// ── Password reset (staff) ──────────────────────────────────────────────────

/** Always resolves, whether or not the address belongs to anyone. */
export const requestPasswordReset = async (
  emailInput: string,
  context: RequestContext,
): Promise<void> => {
  const email = normalizeEmail(emailInput);
  await enforceRateLimit('password-forgot', email);
  if (context.ipAddress) await enforceRateLimit('password-forgot', `ip:${context.ipAddress}`);

  const user = await db.user.findFirst({
    where: { email, deletedAt: null, status: { not: UserStatus.SUSPENDED } },
    select: { id: true, email: true, firstName: true },
  });
  if (!user) {
    logger.info('Password reset requested for an unknown or suspended address');
    return;
  }

  const issued = await issueResetToken(user.id);
  await db.$transaction(async (tx) => {
    await tx.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null, voidedAt: null },
      data: { voidedAt: new Date() },
    });
    await tx.passwordResetToken.create({
      data: {
        id: issued.jti,
        userId: user.id,
        expiresAt: issued.expiresAt,
        requestedIp: context.ipAddress ?? null,
      },
    });
    await recordAudit(
      {
        actor: { userId: user.id, label: user.email, type: 'USER' },
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'User',
        entityId: user.id,
        entityLabel: user.email,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
  });

  const school = await getSchoolProfile();
  const url = `${serverEnv.APP_URL}/staff/reset-password?token=${encodeURIComponent(issued.token)}`;
  await sendMail({
    to: user.email,
    ...passwordResetEmail(
      school.schoolName,
      user.firstName,
      url,
      serverEnv.RESET_TOKEN_TTL_MINUTES,
    ),
  });
};

const INVALID_RESET =
  'This reset link is invalid, already used or expired. Request a new link and try again.';

export const resetPassword = async (
  input: { token: string; password: string },
  context: RequestContext,
): Promise<void> => {
  await enforceRateLimit('password-reset', context.ipAddress ?? `token:${input.token.slice(-24)}`);

  const verified = await verifyResetToken(input.token);
  if (!verified) throw new BadRequestError(INVALID_RESET);

  const ledger = await db.passwordResetToken.findUnique({
    where: { id: verified.jti },
    select: {
      id: true,
      userId: true,
      usedAt: true,
      voidedAt: true,
      expiresAt: true,
      user: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  });

  if (
    !ledger ||
    ledger.userId !== verified.userId ||
    ledger.usedAt ||
    ledger.voidedAt ||
    ledger.expiresAt <= new Date() ||
    ledger.user.deletedAt ||
    ledger.user.status === UserStatus.SUSPENDED
  ) {
    throw new BadRequestError(INVALID_RESET);
  }

  const problems = checkPasswordPolicy(input.password, [
    ledger.user.email,
    ledger.user.firstName,
    ledger.user.lastName,
  ]);
  if (problems.length > 0) {
    throw new ValidationError(
      problems.map((message) => ({ path: 'password', message })),
      'Choose a stronger password.',
    );
  }

  const passwordHash = await hashPassword(input.password);
  await db.$transaction(async (tx) => {
    // Conditional update: two simultaneous submissions cannot both succeed.
    const claimed = await tx.passwordResetToken.updateMany({
      where: { id: ledger.id, usedAt: null, voidedAt: null },
      data: { usedAt: new Date() },
    });
    if (claimed.count !== 1) throw new BadRequestError(INVALID_RESET);

    await tx.user.update({
      where: { id: ledger.userId },
      data: {
        passwordHash,
        passwordSetAt: new Date(),
        mustChangePassword: false,
        failedLoginCount: 0,
        lockedUntil: null,
        ...(ledger.user.status === UserStatus.INVITED ? { status: UserStatus.ACTIVE } : {}),
      },
    });
    await recordAudit(
      {
        actor: { userId: ledger.userId, label: ledger.user.email, type: 'USER' },
        action: 'PASSWORD_RESET_COMPLETED',
        entityType: 'User',
        entityId: ledger.userId,
        entityLabel: ledger.user.email,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
  });

  await revokeAllSessions({ scope: 'STAFF', userId: ledger.userId }, 'Password reset');
  await clearLockout(SessionScope.STAFF, ledger.user.email);
};

// ── Change password (signed in) ─────────────────────────────────────────────

export const changeStaffPassword = async (
  userId: string,
  sessionId: string,
  input: { currentPassword: string; newPassword: string },
  context: RequestContext,
): Promise<void> => {
  const user = await db.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, email: true, firstName: true, lastName: true, passwordHash: true },
  });
  if (!user.passwordHash || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
    throw new ValidationError([
      { path: 'currentPassword', message: 'Your current password is not correct.' },
    ]);
  }
  const problems = checkPasswordPolicy(input.newPassword, [
    user.email,
    user.firstName,
    user.lastName,
  ]);
  if (problems.length > 0) {
    throw new ValidationError(
      problems.map((message) => ({ path: 'newPassword', message })),
      'Choose a stronger password.',
    );
  }

  const passwordHash = await hashPassword(input.newPassword);
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: user.id },
      data: { passwordHash, passwordSetAt: new Date(), mustChangePassword: false },
    });
    await recordAudit(
      {
        actor: { userId: user.id, label: user.email, type: 'USER' },
        action: 'PASSWORD_CHANGED',
        entityType: 'User',
        entityId: user.id,
        entityLabel: user.email,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
  });
  await revokeAllSessions({ scope: 'STAFF', userId: user.id }, 'Password changed', {
    exceptSessionId: sessionId,
  });
};

export const changeStudentPassword = async (
  studentId: string,
  sessionId: string,
  input: { currentPassword: string; newPassword: string },
  context: RequestContext,
): Promise<void> => {
  const student = await db.student.findUniqueOrThrow({
    where: { id: studentId },
    select: {
      id: true,
      admissionNumber: true,
      firstName: true,
      lastName: true,
      passwordHash: true,
    },
  });
  if (
    !student.passwordHash ||
    !(await verifyPassword(input.currentPassword, student.passwordHash))
  ) {
    throw new ValidationError([
      { path: 'currentPassword', message: 'Your current password is not correct.' },
    ]);
  }
  const problems = checkPasswordPolicy(input.newPassword, [
    student.admissionNumber.replace(/\//g, ''),
    student.firstName,
    student.lastName,
  ]);
  if (problems.length > 0) {
    throw new ValidationError(
      problems.map((message) => ({ path: 'newPassword', message })),
      'Choose a stronger password.',
    );
  }

  const passwordHash = await hashPassword(input.newPassword);
  await db.$transaction(async (tx) => {
    await tx.student.update({
      where: { id: student.id },
      data: { passwordHash, mustChangePassword: false },
    });
    await recordAudit(
      {
        actor: { userId: null, label: student.admissionNumber, type: 'STUDENT' },
        action: 'PASSWORD_CHANGED',
        entityType: 'Student',
        entityId: student.id,
        entityLabel: student.admissionNumber,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
  });
  await revokeAllSessions({ scope: 'STUDENT', studentId: student.id }, 'Password changed', {
    exceptSessionId: sessionId,
  });
};

// ── Parents ──────────────────────────────────────────────────────────────────

export type ParentLoginResult = { guardianId: string; session: CreatedSession };

/** Same protections as staff and students: throttles, lockout, generic failures. */
export const authenticateParent = async (
  input: { email: string; password: string; stay?: boolean },
  context: RequestContext,
): Promise<ParentLoginResult> => {
  const email = normalizeEmail(input.email);
  const scope = SessionScope.PARENT;
  await enforceRateLimit('parent-login', email);
  if (context.ipAddress) await enforceRateLimit('login-ip', context.ipAddress);
  await assertNotLockedOut(scope, email);

  const guardian = await db.guardian.findFirst({
    where: { email, deletedAt: null },
    select: { id: true, email: true, status: true, passwordHash: true, lockedUntil: true },
  });
  if (guardian?.lockedUntil && guardian.lockedUntil > new Date()) {
    const seconds = (guardian.lockedUntil.getTime() - Date.now()) / 1000;
    throw new RateLimitError(Math.ceil(seconds), lockoutMessage(seconds));
  }

  const passwordMatches = await checkCredential(input.password, guardian?.passwordHash);
  if (!guardian || !passwordMatches) {
    const lockedFor = await registerFailure(scope, email);
    await recordAttempt(
      email,
      scope,
      false,
      guardian ? 'bad_password' : 'unknown_account',
      context,
    );
    if (guardian) {
      await db.guardian.update({
        where: { id: guardian.id },
        data: {
          failedLoginCount: { increment: 1 },
          ...(lockedFor ? { lockedUntil: new Date(Date.now() + lockedFor * 1000) } : {}),
        },
      });
      await recordAudit({
        actor: { userId: null, label: guardian.email, type: 'PARENT' },
        action: lockedFor ? 'LOCKED_OUT' : 'LOGIN_FAILED',
        entityType: 'Guardian',
        entityId: guardian.id,
        entityLabel: guardian.email,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      });
    }
    if (lockedFor) throw new RateLimitError(lockedFor, lockoutMessage(lockedFor));
    throw new UnauthenticatedError(GENERIC_LOGIN_FAILURE);
  }

  if (guardian.status === UserStatus.SUSPENDED) {
    await recordAttempt(email, scope, false, 'suspended', context);
    throw new ForbiddenError('This parent account is paused. Please contact the school office.');
  }

  const session = await createSession({ scope: 'PARENT', guardianId: guardian.id }, context, {
    staySignedIn: input.stay === true,
  });
  await db.guardian.update({
    where: { id: guardian.id },
    data: {
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
      ...(guardian.status === UserStatus.INVITED ? { status: UserStatus.ACTIVE } : {}),
    },
  });
  await Promise.all([
    resetRateLimit('parent-login', email),
    clearLockout(scope, email),
    recordAttempt(email, scope, true, null, context),
    recordAudit({
      actor: { userId: null, label: guardian.email, type: 'PARENT' },
      action: 'LOGIN',
      entityType: 'Guardian',
      entityId: guardian.id,
      entityLabel: guardian.email,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    }),
  ]);
  return { guardianId: guardian.id, session };
};
