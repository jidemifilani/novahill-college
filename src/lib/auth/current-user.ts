import 'server-only';

import { cache } from 'react';

import { SessionScope, StudentStatus, UserStatus } from '@/generated/prisma/enums';

import { UnauthenticatedError } from '../api/errors';
import { db } from '../db';
import { assertCan, isSuperAdmin } from '../rbac/guard';
import { isPermissionKey, type PermissionKey } from '../rbac/permissions';

import { isMfaRequired } from './mfa-policy';
import { readSessionToken, validateSessionToken } from './session';

/**
 * Request-scoped principals, wrapped in React `cache` so a layout, a page and
 * several components share one database round-trip per request.
 *
 * The loaded record is the authority for every server-side check. A suspended
 * or archived account resolves to null even while holding a valid cookie.
 */

export type CurrentUser = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  jobTitle: string | null;
  mustChangePassword: boolean;
  sessionId: string;
  roles: { key: string; name: string; level: number }[];
  roleKeys: string[];
  permissions: Set<PermissionKey>;
  /** Lowest role level held; 1000 when the user holds no role. */
  level: number;
  isSuperAdmin: boolean;
  mfaEnabled: boolean;
  /** Their role requires two-factor sign-in (see MFA_ENFORCEMENT). */
  mfaRequired: boolean;
};

export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = await readSessionToken(SessionScope.STAFF);
  if (!token) return null;

  const session = await validateSessionToken(token, SessionScope.STAFF);
  if (!session?.userId) return null;

  const user = await db.user.findFirst({
    where: { id: session.userId, deletedAt: null, status: UserStatus.ACTIVE },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      jobTitle: true,
      mustChangePassword: true,
      mfaEnabledAt: true,
      roles: {
        select: {
          role: {
            select: {
              key: true,
              name: true,
              level: true,
              deletedAt: true,
              permissions: { select: { permission: { select: { key: true } } } },
            },
          },
        },
      },
    },
  });
  if (!user) return null;

  const activeRoles = user.roles
    .map((entry) => entry.role)
    .filter((role) => role.deletedAt === null);
  const permissions = new Set<PermissionKey>();
  for (const role of activeRoles) {
    for (const entry of role.permissions) {
      if (isPermissionKey(entry.permission.key)) permissions.add(entry.permission.key);
    }
  }

  const roles = activeRoles.map(({ key, name, level }) => ({ key, name, level }));
  const roleKeys = roles.map((role) => role.key);
  const level = roles.length > 0 ? Math.min(...roles.map((role) => role.level)) : 1000;

  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    fullName: `${user.firstName} ${user.lastName}`.trim(),
    jobTitle: user.jobTitle,
    mustChangePassword: user.mustChangePassword,
    sessionId: session.sessionId,
    roles,
    roleKeys,
    permissions,
    level,
    isSuperAdmin: isSuperAdmin({ permissions, roleKeys, level }),
    mfaEnabled: user.mfaEnabledAt !== null,
    mfaRequired: isMfaRequired(level),
  };
});

export const requireUser = async (): Promise<CurrentUser> => {
  const user = await getCurrentUser();
  if (!user) throw new UnauthenticatedError();
  return user;
};

/** CLAUDE.md section 6: `requirePermission()` server-side, never trust the client. */
export const requirePermission = async (
  ...permissions: readonly PermissionKey[]
): Promise<CurrentUser> => {
  const user = await requireUser();
  assertCan(user, ...permissions);
  return user;
};

// ── Students ─────────────────────────────────────────────────────────────────

export type CurrentStudent = {
  id: string;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  fullName: string;
  classId: string | null;
  className: string | null;
  mustChangePassword: boolean;
  sessionId: string;
};

export const getCurrentStudent = cache(async (): Promise<CurrentStudent | null> => {
  const token = await readSessionToken(SessionScope.STUDENT);
  if (!token) return null;

  const session = await validateSessionToken(token, SessionScope.STUDENT);
  if (!session?.studentId) return null;

  const student = await db.student.findFirst({
    where: { id: session.studentId, deletedAt: null, status: StudentStatus.ACTIVE },
    select: {
      id: true,
      admissionNumber: true,
      firstName: true,
      lastName: true,
      classId: true,
      mustChangePassword: true,
      class: { select: { name: true } },
    },
  });
  if (!student) return null;

  return {
    id: student.id,
    admissionNumber: student.admissionNumber,
    firstName: student.firstName,
    lastName: student.lastName,
    fullName: `${student.firstName} ${student.lastName}`,
    classId: student.classId,
    className: student.class?.name ?? null,
    mustChangePassword: student.mustChangePassword,
    sessionId: session.sessionId,
  };
});

export const requireStudent = async (): Promise<CurrentStudent> => {
  const student = await getCurrentStudent();
  if (!student) throw new UnauthenticatedError('Please sign in to the student portal to continue.');
  return student;
};

// ── Parents ──────────────────────────────────────────────────────────────────

export type CurrentGuardian = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  phone: string | null;
  preferredChannel: 'WHATSAPP' | 'SMS' | 'EMAIL';
  sessionId: string;
  /** Students this parent may see. Every parent-facing query filters by this. */
  childIds: string[];
};

export const getCurrentGuardian = cache(async (): Promise<CurrentGuardian | null> => {
  const token = await readSessionToken(SessionScope.PARENT);
  if (!token) return null;

  const session = await validateSessionToken(token, SessionScope.PARENT);
  if (!session?.guardianId) return null;

  const guardian = await db.guardian.findFirst({
    where: { id: session.guardianId, deletedAt: null, status: UserStatus.ACTIVE },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      preferredChannel: true,
      children: {
        where: { student: { deletedAt: null } },
        select: { studentId: true },
      },
    },
  });
  if (!guardian) return null;

  return {
    id: guardian.id,
    email: guardian.email,
    firstName: guardian.firstName,
    lastName: guardian.lastName,
    fullName: `${guardian.firstName} ${guardian.lastName}`.trim(),
    phone: guardian.phone,
    preferredChannel: guardian.preferredChannel,
    sessionId: session.sessionId,
    childIds: guardian.children.map((child) => child.studentId),
  };
});

export const requireGuardian = async (): Promise<CurrentGuardian> => {
  const guardian = await getCurrentGuardian();
  if (!guardian) throw new UnauthenticatedError();
  return guardian;
};
