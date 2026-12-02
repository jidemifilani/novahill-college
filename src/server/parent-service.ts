import 'server-only';

import { z } from 'zod';

import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '@/lib/api/errors';
import { parseWith } from '@/lib/api/validate';
import { recordAudit } from '@/lib/audit';
import { checkPasswordPolicy, hashPassword, verifyPassword } from '@/lib/auth/password';
import { createSession, revokeAllSessions, type RequestContext } from '@/lib/auth/session';
import type { CurrentGuardian } from '@/lib/auth/current-user';
import { generateToken, hashToken } from '@/lib/auth/tokens';
import { db, type DbClient } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { genericEmail, sendMail } from '@/lib/mailer';
import { enforceRateLimit } from '@/lib/rate-limit';
import { assertCan } from '@/lib/rbac/guard';
import { normalizeEmail } from '@/lib/utils';
import { changePasswordSchema } from '@/lib/validation/auth';
import {
  guardianInviteSchema,
  parentActivateSchema,
  parentPreferencesSchema,
} from '@/lib/validation/parent';
import { UserStatus } from '@/generated/prisma/enums';

import { getSchoolProfile } from './settings-service';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Parent accounts (recommendation 25). One sign-in covers every child linked
 * to it. Staff invite parents from a student's record, and enrolment from an
 * online application invites the applying parent automatically. Parents
 * activate with an emailed link and only ever see children linked to them.
 */

const INVITE_DAYS = 7;
const RESET_MINUTES = 30;

const appUrl = (path: string) => `${serverEnv.APP_URL.replace(/\/$/, '')}${path}`;

const parentAuditActor = (guardian: { id: string; email: string }) => ({
  userId: null,
  label: guardian.email,
  type: 'PARENT' as const,
});

// ── Tokens and emails ───────────────────────────────────────────────────────

const issueToken = async (
  client: DbClient,
  guardianId: string,
  purpose: 'invite' | 'reset',
): Promise<string> => {
  const token = generateToken(32);
  const ttl = purpose === 'invite' ? INVITE_DAYS * 86_400_000 : RESET_MINUTES * 60_000;
  // A new link replaces any unused older one of the same kind.
  await client.guardianToken.updateMany({
    where: { guardianId, purpose, usedAt: null },
    data: { usedAt: new Date() },
  });
  await client.guardianToken.create({
    data: {
      guardianId,
      purpose,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + ttl),
    },
  });
  return token;
};

const sendInvite = async (
  guardian: { email: string; firstName: string },
  childNames: string[],
  token: string,
) => {
  const school = await getSchoolProfile();
  const children = childNames.length ? childNames.join(' and ') : 'your child';
  await sendMail({
    to: guardian.email,
    ...genericEmail(
      school.schoolName,
      `Your ${school.schoolName} parent account`,
      [
        `Dear ${guardian.firstName},`,
        `A parent account has been created for you, so you can follow ${children} at ${school.schoolName}: report cards, notices, fees and more.`,
        `Choose your password with the button below. The link works once and expires in ${INVITE_DAYS} days. Your sign-in name is this email address.`,
      ],
      {
        url: appUrl(`/parent/activate?token=${encodeURIComponent(token)}`),
        label: 'Activate my account',
      },
    ),
  });
};

// ── Staff: managing parents ─────────────────────────────────────────────────

export const listGuardiansForStudent = async (actor: ServiceActor, studentId: string) => {
  assertCan(actor, 'student.read');
  const links = await db.guardianStudent.findMany({
    where: { studentId, guardian: { deletedAt: null } },
    orderBy: { createdAt: 'asc' },
    select: {
      relationship: true,
      guardian: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          status: true,
          lastLoginAt: true,
        },
      },
    },
  });
  return links.map((link) => ({ relationship: link.relationship, ...link.guardian }));
};

/**
 * Links a parent to a student, creating the account when the email is new.
 * Parents without a password are sent an activation link.
 */
export const addGuardianToStudent = async (
  actor: ServiceActor,
  studentId: string,
  input: unknown,
) => {
  assertCan(actor, 'guardian.manage');
  const data = parseWith(guardianInviteSchema, input);

  const outcome = await db.$transaction(async (tx) => {
    const student = await tx.student.findFirst({
      where: { id: studentId, deletedAt: null },
      select: { id: true, firstName: true, lastName: true, admissionNumber: true },
    });
    if (!student) throw new NotFoundError('Student');

    let guardian = await tx.guardian.findUnique({ where: { email: data.email } });
    if (guardian?.deletedAt)
      throw new ConflictError(
        'That parent account was archived. Ask an administrator to restore it.',
      );
    const created = !guardian;
    guardian ??= await tx.guardian.create({
      data: {
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone ?? null,
      },
    });

    const existing = await tx.guardianStudent.findUnique({
      where: { guardianId_studentId: { guardianId: guardian.id, studentId } },
    });
    if (existing) throw new ConflictError('That parent is already linked to this student.');
    await tx.guardianStudent.create({
      data: { guardianId: guardian.id, studentId, relationship: data.relationship },
    });

    const needsInvite = !guardian.passwordHash;
    const token = needsInvite ? await issueToken(tx, guardian.id, 'invite') : null;
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: needsInvite ? 'INVITED' : 'LINKED',
        entityType: 'Guardian',
        entityId: guardian.id,
        entityLabel: guardian.email,
        after: {
          student: student.admissionNumber,
          relationship: data.relationship,
          newAccount: created,
        },
        ...auditContextFor(actor),
      },
      tx,
    );
    return { guardian, token, childName: `${student.firstName} ${student.lastName}`, created };
  });

  if (outcome.token) await sendInvite(outcome.guardian, [outcome.childName], outcome.token);
  return {
    guardianId: outcome.guardian.id,
    invited: Boolean(outcome.token),
    created: outcome.created,
  };
};

export const resendGuardianInvite = async (actor: ServiceActor, guardianId: string) => {
  assertCan(actor, 'guardian.manage');
  const guardian = await db.guardian.findFirst({
    where: { id: guardianId, deletedAt: null },
    include: { children: { select: { student: { select: { firstName: true, lastName: true } } } } },
  });
  if (!guardian) throw new NotFoundError('Parent');
  if (guardian.passwordHash) {
    throw new ConflictError(
      'This parent has already activated their account. They can use "Forgotten your password?" if needed.',
    );
  }
  const token = await db.$transaction(async (tx) => {
    const issued = await issueToken(tx, guardian.id, 'invite');
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'INVITED',
        entityType: 'Guardian',
        entityId: guardian.id,
        entityLabel: guardian.email,
        after: { resent: true },
        ...auditContextFor(actor),
      },
      tx,
    );
    return issued;
  });
  await sendInvite(
    guardian,
    guardian.children.map((child) => `${child.student.firstName} ${child.student.lastName}`),
    token,
  );
};

export const unlinkGuardian = async (
  actor: ServiceActor,
  studentId: string,
  guardianId: string,
) => {
  assertCan(actor, 'guardian.manage');
  const remaining = await db.$transaction(async (tx) => {
    const link = await tx.guardianStudent.findUnique({
      where: { guardianId_studentId: { guardianId, studentId } },
      include: {
        guardian: { select: { email: true } },
        student: { select: { admissionNumber: true } },
      },
    });
    if (!link) throw new NotFoundError('Link between parent and student');
    await tx.guardianStudent.delete({ where: { guardianId_studentId: { guardianId, studentId } } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UNLINKED',
        entityType: 'Guardian',
        entityId: guardianId,
        entityLabel: link.guardian.email,
        before: { student: link.student.admissionNumber, relationship: link.relationship },
        ...auditContextFor(actor),
      },
      tx,
    );
    return tx.guardianStudent.count({ where: { guardianId } });
  });
  // A parent with no children left has nothing to see: sign them out everywhere.
  if (remaining === 0) {
    await revokeAllSessions({ scope: 'PARENT', guardianId }, 'No linked children');
  }
};

/**
 * Called inside the enrolment transaction: links the applying parent to the
 * new student, creating their account when needed. Returns what to email
 * once the transaction has committed.
 */
export const linkGuardianAtEnrolment = async (
  tx: DbClient,
  studentId: string,
  application: {
    guardianEmail: string;
    guardianName: string;
    guardianPhone: string;
    guardianRelationship: string;
  },
): Promise<{ guardianId: string; email: string; firstName: string; token: string | null }> => {
  const email = normalizeEmail(application.guardianEmail);
  const parts = application.guardianName
    .replace(/^(mr|mrs|ms|miss|dr|chief|engr|prof|alhaji|alhaja|pastor)\.?\s+/i, '')
    .trim()
    .split(/\s+/);
  const firstName = parts[0] ?? application.guardianName;
  const lastName = parts.slice(1).join(' ') || firstName;

  let guardian = await tx.guardian.findUnique({ where: { email } });
  guardian ??= await tx.guardian.create({
    data: { email, firstName, lastName, phone: application.guardianPhone },
  });
  await tx.guardianStudent.upsert({
    where: { guardianId_studentId: { guardianId: guardian.id, studentId } },
    create: {
      guardianId: guardian.id,
      studentId,
      relationship: application.guardianRelationship.slice(0, 40),
    },
    update: {},
  });
  const token = guardian.passwordHash ? null : await issueToken(tx, guardian.id, 'invite');
  return { guardianId: guardian.id, email: guardian.email, firstName: guardian.firstName, token };
};

export const sendEnrolmentInvite = async (
  invite: { email: string; firstName: string; token: string | null },
  childName: string,
) => {
  if (!invite.token) return;
  try {
    await sendInvite(invite, [childName], invite.token);
  } catch (error) {
    logger.error('Could not send the parent invitation', { error });
  }
};

// ── Parents: activation and password reset ─────────────────────────────────

const INVALID_LINK =
  'This link is invalid, already used or expired. Ask the school office for a new invitation, or use "Forgotten your password?".';

/**
 * Both activation (invite) and reset links end here: the parent chooses a
 * password and is signed in straight away.
 */
export const completeParentLink = async (input: unknown, context: RequestContext) => {
  const data = parseWith(parentActivateSchema, input);
  await enforceRateLimit('password-reset', context.ipAddress ?? `token:${data.token.slice(-24)}`);

  const row = await db.guardianToken.findUnique({
    where: { tokenHash: hashToken(data.token) },
    include: { guardian: true },
  });
  if (
    !row ||
    row.usedAt ||
    row.expiresAt <= new Date() ||
    row.guardian.deletedAt ||
    row.guardian.status === UserStatus.SUSPENDED
  ) {
    throw new BadRequestError(INVALID_LINK);
  }
  const { guardian } = row;
  const problems = checkPasswordPolicy(data.password, [
    guardian.email,
    guardian.firstName,
    guardian.lastName,
  ]);
  if (problems.length > 0) {
    throw new ValidationError(
      problems.map((message) => ({ path: 'password', message })),
      'Choose a stronger password.',
    );
  }
  const passwordHash = await hashPassword(data.password);

  await db.$transaction(async (tx) => {
    const spent = await tx.guardianToken.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: new Date() },
    });
    if (spent.count !== 1) throw new BadRequestError(INVALID_LINK);
    await tx.guardian.update({
      where: { id: guardian.id },
      data: {
        passwordHash,
        status: UserStatus.ACTIVE,
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    });
    await recordAudit(
      {
        actor: parentAuditActor(guardian),
        action: row.purpose === 'invite' ? 'UPDATE' : 'PASSWORD_RESET_COMPLETED',
        entityType: 'Guardian',
        entityId: guardian.id,
        entityLabel: guardian.email,
        after: row.purpose === 'invite' ? { activated: true } : undefined,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
  });
  if (row.purpose === 'reset') {
    await revokeAllSessions({ scope: 'PARENT', guardianId: guardian.id }, 'Password reset');
  }
  return createSession({ scope: 'PARENT', guardianId: guardian.id }, context);
};

/** Always answers the same way, so it cannot reveal which emails have accounts. */
export const requestParentReset = async (emailInput: string, context: RequestContext) => {
  const email = normalizeEmail(emailInput);
  await enforceRateLimit('password-forgot', `parent:${email}`);
  if (context.ipAddress) await enforceRateLimit('password-forgot', `ip:${context.ipAddress}`);

  const guardian = await db.guardian.findFirst({
    where: { email, deletedAt: null, status: { not: UserStatus.SUSPENDED } },
  });
  if (!guardian) {
    logger.info('Parent password reset requested for an unknown address');
    return;
  }
  const purpose = guardian.passwordHash ? 'reset' : 'invite';
  const token = await db.$transaction(async (tx) => {
    const issued = await issueToken(tx, guardian.id, purpose);
    await recordAudit(
      {
        actor: parentAuditActor(guardian),
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'Guardian',
        entityId: guardian.id,
        entityLabel: guardian.email,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
    return issued;
  });
  const school = await getSchoolProfile();
  const page = purpose === 'reset' ? 'reset-password' : 'activate';
  await sendMail({
    to: guardian.email,
    ...genericEmail(
      school.schoolName,
      purpose === 'reset' ? 'Reset your parent portal password' : 'Activate your parent account',
      [
        `Dear ${guardian.firstName},`,
        purpose === 'reset'
          ? `Use the button below to choose a new password. The link works once and expires in ${RESET_MINUTES} minutes.`
          : `Your account has not been activated yet. Use the button below to choose a password. The link expires in ${INVITE_DAYS} days.`,
        'If you did not ask for this, you can ignore this email.',
      ],
      {
        url: appUrl(`/parent/${page}?token=${encodeURIComponent(token)}`),
        label: purpose === 'reset' ? 'Choose a new password' : 'Activate my account',
      },
    ),
  });
};

// ── Parents: their own account ──────────────────────────────────────────────

export const updateParentPreferences = async (
  guardian: CurrentGuardian,
  input: unknown,
  context: RequestContext,
) => {
  const data = parseWith(parentPreferencesSchema, input);
  await db.$transaction(async (tx) => {
    await tx.guardian.update({
      where: { id: guardian.id },
      data: {
        phone: data.phone ?? null,
        preferredChannel: data.preferredChannel,
        ...(data.newsletter === undefined ? {} : { newsletter: data.newsletter }),
      },
    });
    await recordAudit(
      {
        actor: parentAuditActor(guardian),
        action: 'UPDATE',
        entityType: 'Guardian',
        entityId: guardian.id,
        entityLabel: guardian.email,
        before: { phone: guardian.phone, preferredChannel: guardian.preferredChannel },
        after: {
          phone: data.phone ?? null,
          preferredChannel: data.preferredChannel,
          newsletter: data.newsletter,
        },
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
      },
      tx,
    );
  });
};

export const changeParentPassword = async (
  guardian: CurrentGuardian,
  input: unknown,
  context: RequestContext,
) => {
  const data = parseWith(changePasswordSchema, input);
  const row = await db.guardian.findUniqueOrThrow({
    where: { id: guardian.id },
    select: { passwordHash: true },
  });
  if (!row.passwordHash || !(await verifyPassword(data.currentPassword, row.passwordHash))) {
    throw new ValidationError([
      { path: 'currentPassword', message: 'Your current password is not right.' },
    ]);
  }
  const problems = checkPasswordPolicy(data.newPassword, [
    guardian.email,
    guardian.firstName,
    guardian.lastName,
  ]);
  if (problems.length > 0) {
    throw new ValidationError(problems.map((message) => ({ path: 'newPassword', message })));
  }
  await db.guardian.update({
    where: { id: guardian.id },
    data: { passwordHash: await hashPassword(data.newPassword) },
  });
  await revokeAllSessions({ scope: 'PARENT', guardianId: guardian.id }, 'Password changed', {
    exceptSessionId: guardian.sessionId,
  });
  await recordAudit({
    actor: parentAuditActor(guardian),
    action: 'PASSWORD_CHANGED',
    entityType: 'Guardian',
    entityId: guardian.id,
    entityLabel: guardian.email,
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
};

export const signOutParentEverywhere = async (
  guardian: CurrentGuardian,
  context: RequestContext,
) => {
  const ended = await revokeAllSessions(
    { scope: 'PARENT', guardianId: guardian.id },
    'Signed out everywhere',
  );
  await recordAudit({
    actor: parentAuditActor(guardian),
    action: 'SESSIONS_REVOKED',
    entityType: 'Guardian',
    entityId: guardian.id,
    entityLabel: guardian.email,
    after: { ended },
    ipAddress: context.ipAddress,
    userAgent: context.userAgent,
  });
  return ended;
};

// ── Parents: their children ─────────────────────────────────────────────────

/** Throws unless this parent is linked to this student. */
export const assertParentOf = (guardian: Pick<CurrentGuardian, 'childIds'>, studentId: string) => {
  if (!guardian.childIds.includes(studentId)) {
    throw new ForbiddenError('You can only see children linked to your account.');
  }
};

export const listChildrenForParent = async (guardian: CurrentGuardian) => {
  if (guardian.childIds.length === 0) return [];
  const students = await db.student.findMany({
    where: { id: { in: guardian.childIds }, deletedAt: null },
    orderBy: [{ dateOfBirth: 'asc' }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      admissionNumber: true,
      status: true,
      classId: true,
      class: { select: { name: true, level: true } },
      guardians: { where: { guardianId: guardian.id }, select: { relationship: true } },
    },
  });
  return students.map((student) => ({
    ...student,
    relationship: student.guardians[0]?.relationship ?? 'Parent',
  }));
};

export const childIdSchema = z.uuid();
