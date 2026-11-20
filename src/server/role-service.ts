import 'server-only';
import { parseWith } from '@/lib/api/validate';

import { ConflictError, ForbiddenError, NotFoundError } from '@/lib/api/errors';
import { recordAudit } from '@/lib/audit';
import { db } from '@/lib/db';
import { assertCan, assertCanActOnLevel, can } from '@/lib/rbac/guard';
import { SUPER_ADMIN_ROLE_KEY, type PermissionKey } from '@/lib/rbac/permissions';
import { rolePermissionsSchema, roleSchema } from '@/lib/validation/admin';
import { slugify } from '@/lib/utils';

import { alertSecurityEvent } from './security-alerts';
import { auditActorFor, auditContextFor, type ServiceActor } from './types';

/**
 * Roles and their permissions. Nobody can grant a permission they do not hold
 * themselves, define a role that outranks them, or edit Super Admin.
 */

export const listRoles = async (actor: ServiceActor) => {
  assertCan(actor, 'role.read');
  const roles = await db.role.findMany({
    where: { deletedAt: null },
    orderBy: [{ level: 'asc' }, { name: 'asc' }],
    include: {
      _count: { select: { users: true } },
      permissions: { select: { permission: { select: { key: true } } } },
    },
  });
  return roles.map((role) => ({
    id: role.id,
    key: role.key,
    name: role.name,
    description: role.description,
    level: role.level,
    isSystem: role.isSystem,
    userCount: role._count.users,
    permissions: role.permissions.map((entry) => entry.permission.key as PermissionKey),
  }));
};

export const listAssignableRoles = async () =>
  db.role.findMany({
    where: { deletedAt: null },
    orderBy: [{ level: 'asc' }, { name: 'asc' }],
    select: { key: true, name: true, level: true, description: true },
  });

const assertGrantable = (actor: ServiceActor, permissions: readonly PermissionKey[]) => {
  const missing = permissions.filter((permission) => !can(actor, permission));
  if (missing.length > 0) {
    throw new ForbiddenError(
      `You cannot grant permissions you do not hold yourself: ${missing.join(', ')}.`,
    );
  }
};

const setPermissions = async (
  tx: Parameters<Parameters<typeof db.$transaction>[0]>[0],
  roleId: string,
  keys: readonly PermissionKey[],
) => {
  const rows = await tx.permission.findMany({
    where: { key: { in: [...keys] } },
    select: { id: true },
  });
  await tx.rolePermission.deleteMany({ where: { roleId } });
  if (rows.length > 0)
    await tx.rolePermission.createMany({
      data: rows.map((row) => ({ roleId, permissionId: row.id })),
    });
};

export const createRole = async (actor: ServiceActor, input: unknown) => {
  assertCan(actor, 'role.create');
  const data = parseWith(roleSchema, input);
  assertCanActOnLevel(actor, data.level, 'a role at that level');
  assertGrantable(actor, data.permissions);

  const key = slugify(data.name).replace(/-/g, '_').slice(0, 60) || 'role';
  if (await db.role.findUnique({ where: { key }, select: { id: true } })) {
    throw new ConflictError('A role with that name already exists.', [
      { path: 'name', message: 'Already in use.' },
    ]);
  }

  return db.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: {
        key,
        name: data.name,
        description: data.description ?? null,
        level: data.level,
        isSystem: false,
      },
    });
    await setPermissions(tx, role.id, data.permissions);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'CREATE',
        entityType: 'Role',
        entityId: role.id,
        entityLabel: role.name,
        after: { level: data.level, permissions: data.permissions },
        ...auditContextFor(actor),
      },
      tx,
    );
    return role;
  });
};

export const updateRolePermissions = async (actor: ServiceActor, id: string, input: unknown) => {
  assertCan(actor, 'role.update');
  const data = parseWith(rolePermissionsSchema, input);

  const result = await db.$transaction(async (tx) => {
    const role = await tx.role.findFirst({
      where: { id, deletedAt: null },
      include: { permissions: { select: { permission: { select: { key: true } } } } },
    });
    if (!role) throw new NotFoundError('Role');
    if (role.key === SUPER_ADMIN_ROLE_KEY)
      throw new ForbiddenError('Super Admin always holds every permission and cannot be edited.');
    assertCanActOnLevel(actor, role.level, 'this role');

    const before = role.permissions.map((entry) => entry.permission.key as PermissionKey).sort();
    const after = [...new Set(data.permissions)].sort() as PermissionKey[];
    // Only the difference has to be grantable: an actor may keep permissions
    // on a role that they themselves lack, but cannot add new ones.
    assertGrantable(
      actor,
      after.filter((key) => !before.includes(key)),
    );
    assertGrantable(
      actor,
      before.filter((key) => !after.includes(key)),
    );

    await setPermissions(tx, id, after);
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'PERMISSIONS_CHANGED',
        entityType: 'Role',
        entityId: id,
        entityLabel: role.name,
        before: { removed: before.filter((key) => !after.includes(key)) },
        after: { added: after.filter((key) => !before.includes(key)) },
        ...auditContextFor(actor),
      },
      tx,
    );
    return {
      permissions: after,
      roleName: role.name,
      added: after.filter((key) => !before.includes(key)),
      removed: before.filter((key) => !after.includes(key)),
    };
  });
  if (result.added.length > 0 || result.removed.length > 0) {
    await alertSecurityEvent(actor, {
      title: `permissions changed on ${result.roleName}`,
      detail: [
        `The "${result.roleName}" role was edited.`,
        result.added.length ? `Added: ${result.added.join(', ')}` : null,
        result.removed.length ? `Removed: ${result.removed.join(', ')}` : null,
      ]
        .filter(Boolean)
        .join('\n'),
    });
  }
  return { permissions: result.permissions };
};

export const deleteRole = async (actor: ServiceActor, id: string): Promise<void> => {
  assertCan(actor, 'role.delete');
  await db.$transaction(async (tx) => {
    const role = await tx.role.findFirst({
      where: { id, deletedAt: null },
      include: { _count: { select: { users: true } } },
    });
    if (!role) throw new NotFoundError('Role');
    if (role.isSystem) throw new ForbiddenError('Built-in roles cannot be deleted.');
    assertCanActOnLevel(actor, role.level, 'this role');
    if (role._count.users > 0) {
      throw new ConflictError(
        `${role._count.users} staff member(s) still hold this role. Move them to another role first.`,
      );
    }
    await tx.role.update({ where: { id }, data: { deletedAt: new Date() } });
    await recordAudit(
      {
        actor: auditActorFor(actor),
        action: 'DELETE',
        entityType: 'Role',
        entityId: id,
        entityLabel: role.name,
        before: { level: role.level },
        ...auditContextFor(actor),
      },
      tx,
    );
  });
};
