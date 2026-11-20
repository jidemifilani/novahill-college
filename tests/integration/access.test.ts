import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ForbiddenError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import { updateRolePermissions } from '@/server/role-service';
import { createUser, setUserRoles, updateUser } from '@/server/user-service';

import { createStaff, resetDatabase } from './helpers';

vi.mock('@/lib/mailer', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/mailer')>()),
  sendMail: async () => undefined,
}));

describe('privilege escalation guards', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('stops a principal from granting Super Admin, to themselves or anyone', async () => {
    const { user, actor } = await createStaff('principal');
    await expect(
      setUserRoles(actor, user.id, { roleKeys: ['super_admin'] }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      createUser(actor, {
        firstName: 'New',
        lastName: 'Admin',
        email: 'new@school.test',
        roleKeys: ['super_admin'],
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('stops a lower-ranked officer from editing an account that outranks them', async () => {
    const { user: principal } = await createStaff('principal');
    const { actor: officer } = await createStaff('exams_officer');
    const withUpdate = {
      ...officer,
      permissions: [...(officer.permissions as string[]), 'user.update'] as never,
    };
    await expect(
      updateUser(withUpdate, principal.id, {
        firstName: 'Hijacked',
        lastName: 'Account',
        status: 'SUSPENDED',
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect((await db.user.findUniqueOrThrow({ where: { id: principal.id } })).status).toBe(
      'ACTIVE',
    );
  });

  it('never removes the last Super Admin', async () => {
    const { user, actor } = await createStaff('super_admin');
    await expect(setUserRoles(actor, user.id, { roleKeys: ['principal'] })).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });

  it('stops anyone granting a permission they do not hold', async () => {
    const { actor } = await createStaff('principal');
    const custom = await db.role.create({
      data: { key: 'librarian', name: 'Librarian', level: 60 },
    });
    // Principals hold every permission except role.*; granting role.update must fail.
    await expect(
      updateRolePermissions(
        { ...actor, permissions: [...(actor.permissions as string[]), 'role.update'] as never },
        custom.id,
        { permissions: ['role.delete'] },
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('records role changes with before and after', async () => {
    const { actor } = await createStaff('super_admin');
    const { user } = await createStaff('teacher');
    await setUserRoles(actor, user.id, { roleKeys: ['teacher', 'communications'] });
    const audit = await db.auditLog.findFirstOrThrow({
      where: { action: 'ROLES_ASSIGNED', entityId: user.id },
    });
    expect(audit.before).toEqual({ roles: ['teacher'] });
    expect(audit.after).toEqual({ roles: ['communications', 'teacher'] });
  });
});
