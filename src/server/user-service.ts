import 'server-only';
import { parseWith } from '@/lib/api/validate';

import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '@/lib/api/errors';
import { diffSnapshots, recordAudit } from '@/lib/audit';
import { generateTemporaryPassword, hashPassword } from '@/lib/auth/password';
import { revokeAllSessions } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { sendMail, staffWelcomeEmail } from '@/lib/mailer';
import { assertCan, assertCanActOnLevel, canActOnLevel } from '@/lib/rbac/guard';
import { SUPER_ADMIN_ROLE_KEY } from '@/lib/rbac/permissions';
import { userCreateSchema, userRolesSchema, userUpdateSchema } from '@/lib/validation/admin';
import { SessionScope } from '@/generated/prisma/enums';

import { clearLockout } from './auth-service';
import { getSchoolProfile } from './settings-service';
import { alertSecurityEvent } from './security-alerts';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Staff accounts. Every change is checked against the actor's authority level
 * so nobody can edit, suspend or promote an account that outranks them, and a
 * person cannot suspend or demote themselves into a locked-out school.
 */

const levelOf = (roles: { role: { level: number; deletedAt: Date | null } }[]): number => {
  const levels = roles
    .filter((entry) => entry.role.deletedAt === null)
    .map((entry) => entry.role.level);
  return levels.length > 0 ? Math.min(...levels) : 1000;
};

const roleInclude = { roles: { include: { role: true } } } as const;

export const listUsers = async (actor: ServiceActor) => {
  assertCan(actor, 'user.read');
  const users = await db.user.findMany({
    where: { deletedAt: null },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    include: roleInclude,
  });
  return users.map((user) => ({
    id: user.id,
    name: `${user.firstName} ${user.lastName}`,
    email: user.email,
    jobTitle: user.jobTitle,
    status: user.status,
    lastLoginAt: user.lastLoginAt,
    locked: user.lockedUntil !== null && user.lockedUntil > new Date(),
    roles: user.roles
      .filter((entry) => entry.role.deletedAt === null)
      .map((entry) => entry.role.name),
  }));
};

export const getUser = async (actor: ServiceActor, id: string) => {
  assertCan(actor, 'user.read');
  const user = await db.user.findFirst({ where: { id, deletedAt: null }, include: roleInclude });
  if (!user) throw new NotFoundError('Staff member');
  const sessions = await db.session.count({
    where: { userId: id, revokedAt: null, expiresAt: { gt: new Date() } },
  });
  // Secrets never leave this function, even towards a server component.
  const {
    passwordHash: _hidden,
    mfaSecret: _seed,
    mfaPendingSecret: _pending,
    mfaRecoveryCodes: _codes,
    ...safe
  } = user;
  return {
    ...safe,
    level: levelOf(user.roles),
    roleKeys: user.roles
      .filter((entry) => entry.role.deletedAt === null)
      .map((entry) => entry.role.key),
    activeSessions: sessions,
    locked: user.lockedUntil !== null && user.lockedUntil > new Date(),
    canManage: canActOnLevel(actor, levelOf(user.roles)),
  };
};

const resolveRoles = async (actor: ServiceActor, roleKeys: string[]) => {
  const roles = await db.role.findMany({ where: { key: { in: roleKeys }, deletedAt: null } });
  if (roles.length !== new Set(roleKeys).size) {
    throw new ValidationError([
      { path: 'roleKeys', message: 'One of the chosen roles no longer exists.' },
    ]);
  }
  for (const role of roles) {
    if (!canActOnLevel(actor, role.level)) {
      throw new ForbiddenError(
        `You cannot grant the "${role.name}" role, because it outranks your own.`,
      );
    }
  }
  return roles;
};

export const createUser = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'user.create');
  assertCan(actor, 'user.assign_roles');
  const data = parseWith(userCreateSchema, input);

  const clash = await db.user.findUnique({ where: { email: data.email }, select: { id: true } });
  if (clash)
    throw new ConflictError('A staff account already uses that email address.', [
      { path: 'email', message: 'Already in use.' },
    ]);

  const roles = await resolveRoles(actor, data.roleKeys);
  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await hashPassword(temporaryPassword);

  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: data.email,
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone ?? null,
        jobTitle: data.jobTitle ?? null,
        passwordHash,
        passwordSetAt: new Date(),
        mustChangePassword: true,
        status: 'INVITED',
        roles: { create: roles.map((role) => ({ roleId: role.id, assignedById: actor.id })) },
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'User',
        entityId: created.id,
        entityLabel: created.email,
        after: {
          email: created.email,
          firstName: created.firstName,
          lastName: created.lastName,
          roles: data.roleKeys,
        },
        ...auditContextFor(actor),
      },
      tx,
    );
    return created;
  });

  const school = await getSchoolProfile();
  await sendMail({
    to: user.email,
    ...staffWelcomeEmail(
      school.schoolName,
      user.firstName,
      `${serverEnv.APP_URL}/staff/login`,
      temporaryPassword,
    ),
  });
  return { id: user.id, temporaryPassword };
};

export const updateUser = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'user.update');
  const data = parseWith(userUpdateSchema, input);
  return db.$transaction(async (tx) => {
    const existing = await tx.user.findFirst({
      where: { id, deletedAt: null },
      include: roleInclude,
    });
    if (!existing) throw new NotFoundError('Staff member');
    assertCanActOnLevel(actor, levelOf(existing.roles));
    if (id === actor.id && data.status === 'SUSPENDED') {
      throw new ForbiddenError('You cannot suspend your own account.');
    }

    const status =
      data.status === 'ACTIVE' && existing.status === 'INVITED' ? 'INVITED' : data.status;
    const updated = await tx.user.update({
      where: { id },
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        phone: data.phone ?? null,
        jobTitle: data.jobTitle ?? null,
        status,
      },
    });
    if (status === 'SUSPENDED' && existing.status !== 'SUSPENDED') {
      await tx.session.updateMany({
        where: { userId: id, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'Account suspended' },
      });
    }
    const diff = diffSnapshots(
      {
        firstName: existing.firstName,
        lastName: existing.lastName,
        phone: existing.phone,
        jobTitle: existing.jobTitle,
        status: existing.status,
      },
      {
        firstName: updated.firstName,
        lastName: updated.lastName,
        phone: updated.phone,
        jobTitle: updated.jobTitle,
        status: updated.status,
      },
    );
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'UPDATE',
        entityType: 'User',
        entityId: id,
        entityLabel: updated.email,
        before: diff.before,
        after: diff.after,
        ...auditContextFor(actor),
      },
      tx,
    );
    return updated;
  });
};

export const setUserRoles = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'user.assign_roles');
  const data = parseWith(userRolesSchema, input);
  const roles = await resolveRoles(actor, data.roleKeys);

  const result = await db.$transaction(async (tx) => {
    const existing = await tx.user.findFirst({
      where: { id, deletedAt: null },
      include: roleInclude,
    });
    if (!existing) throw new NotFoundError('Staff member');
    assertCanActOnLevel(actor, levelOf(existing.roles));

    const before = existing.roles.map((entry) => entry.role.key).sort();
    const after = roles.map((role) => role.key).sort();

    // Never let the last super admin lose the role, or nobody can edit roles again.
    if (before.includes(SUPER_ADMIN_ROLE_KEY) && !after.includes(SUPER_ADMIN_ROLE_KEY)) {
      const others = await tx.userRole.count({
        where: {
          role: { key: SUPER_ADMIN_ROLE_KEY },
          userId: { not: id },
          user: { deletedAt: null, status: { not: 'SUSPENDED' } },
        },
      });
      if (others === 0)
        throw new ForbiddenError(
          'This is the only Super Admin. Give the role to someone else first.',
        );
    }

    await tx.userRole.deleteMany({ where: { userId: id } });
    await tx.userRole.createMany({
      data: roles.map((role) => ({ userId: id, roleId: role.id, assignedById: actor.id })),
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'ROLES_ASSIGNED',
        entityType: 'User',
        entityId: id,
        entityLabel: existing.email,
        before: { roles: before },
        after: { roles: after },
        ...auditContextFor(actor),
      },
      tx,
    );
    return { roleKeys: after, email: existing.email, before };
  });
  if (result.before.join() !== result.roleKeys.join()) {
    await alertSecurityEvent(actor, {
      title: `roles changed for ${result.email}`,
      detail: `Roles for ${result.email} changed from [${result.before.join(', ') || 'none'}] to [${result.roleKeys.join(', ') || 'none'}].`,
    });
  }
  return { roleKeys: result.roleKeys };
};

export const archiveUser = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'user.delete');
  if (id === actor.id) throw new ForbiddenError('You cannot archive your own account.');
  await db.$transaction(async (tx) => {
    const existing = await tx.user.findFirst({
      where: { id, deletedAt: null },
      include: roleInclude,
    });
    if (!existing) throw new NotFoundError('Staff member');
    assertCanActOnLevel(actor, levelOf(existing.roles));
    await tx.user.update({ where: { id }, data: { deletedAt: new Date(), status: 'SUSPENDED' } });
    await tx.session.updateMany({
      where: { userId: id, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'Account archived' },
    });
    await tx.teachingAssignment.deleteMany({ where: { userId: id } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'User',
        entityId: id,
        entityLabel: existing.email,
        before: { status: existing.status },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};

/** Sets a new temporary password and signs the person out everywhere. */
export const forcePasswordReset = async (
  actor: ServiceActor,
  id: string,
): Promise<{ temporaryPassword: string }> => {
  assertCan(actor, 'user.reset_password');
  const existing = await db.user.findFirst({
    where: { id, deletedAt: null },
    include: roleInclude,
  });
  if (!existing) throw new NotFoundError('Staff member');
  assertCanActOnLevel(actor, levelOf(existing.roles));

  const temporaryPassword = generateTemporaryPassword();
  await db.$transaction(async (tx) => {
    await tx.user.update({
      where: { id },
      data: {
        passwordHash: await hashPassword(temporaryPassword),
        passwordSetAt: new Date(),
        mustChangePassword: true,
        failedLoginCount: 0,
        lockedUntil: null,
      },
    });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'PASSWORD_FORCE_RESET',
        entityType: 'User',
        entityId: id,
        entityLabel: existing.email,
        ...auditContextFor(actor),
      },
      tx,
    );
  });
  await revokeAllSessions({ scope: 'STAFF', userId: id }, 'Password reset by administrator');
  await clearLockout(SessionScope.STAFF, existing.email);
  return { temporaryPassword };
};

export const revokeUserSessions = async (
  actor: ServiceActor,
  id: string,
): Promise<{ revoked: number }> => {
  assertCan(actor, 'user.revoke_sessions');
  const existing = await db.user.findFirst({
    where: { id, deletedAt: null },
    include: roleInclude,
  });
  if (!existing) throw new NotFoundError('Staff member');
  assertCanActOnLevel(actor, levelOf(existing.roles));
  const revoked = await revokeAllSessions(
    { scope: 'STAFF', userId: id },
    'Signed out by administrator',
    id === actor.id && actor.sessionId ? { exceptSessionId: actor.sessionId } : undefined,
  );
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'SESSIONS_REVOKED',
    entityType: 'User',
    entityId: id,
    entityLabel: existing.email,
    after: { revoked },
    ...auditContextFor(actor),
  });
  return { revoked };
};

export const unlockUser = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'user.unlock');
  const existing = await db.user.findFirst({
    where: { id, deletedAt: null },
    include: roleInclude,
  });
  if (!existing) throw new NotFoundError('Staff member');
  assertCanActOnLevel(actor, levelOf(existing.roles));
  await db.user.update({ where: { id }, data: { failedLoginCount: 0, lockedUntil: null } });
  await clearLockout(SessionScope.STAFF, existing.email);
  await recordAudit({
    actor: auditActorFor(actor),
    action: 'UNLOCKED',
    entityType: 'User',
    entityId: id,
    entityLabel: existing.email,
    ...auditContextFor(actor),
  });
};

/** Staff who can be form teachers or be assigned subjects. */
export const listTeachingStaff = async () =>
  db.user.findMany({
    where: { deletedAt: null, status: { not: 'SUSPENDED' } },
    orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
    select: { id: true, firstName: true, lastName: true, jobTitle: true },
  });
