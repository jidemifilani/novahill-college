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

export type StaffLoginResult = {
  userId: string;
  mustChangePassword: boolean;
  session: CreatedSession;
};

export const authenticateStaff = async (
  input: { email: string; password: string },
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
    resetRateLimit('staff-login', email),
    clearLockout(scope, email),
    recordAttempt(email, scope, true, null, context),
    recordAudit({
      actor: { userId: user.id, label: user.email, type: 'USER' },
      action: 'LOGIN',
      entityType: 'User',
      entityId: user.id,
      entityLabel: user.email,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
    }),
  ]);

  return { userId: user.id, mustChangePassword: user.mustChangePassword, session };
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
    type: 'USER' | 'STUDENT';
    entityId: string;
  } | null,
  context: RequestContext,
): Promise<void> => {
  if (token) await revokeSessionByToken(token, 'Signed out');
  if (actor) {
    await recordAudit({
      actor: { userId: actor.userId, label: actor.label, type: actor.type },
      action: 'LOGOUT',
      entityType: actor.type === 'USER' ? 'User' : 'Student',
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
