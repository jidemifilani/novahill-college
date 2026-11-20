import { ForbiddenError } from '../api/errors';

import { SUPER_ADMIN_ROLE_KEY, type PermissionKey } from './permissions';

/**
 * Pure authorization predicates. They take an already-loaded principal and
 * never touch the database, so they are trivially unit-testable and usable in
 * the UI to hide controls. Hiding is cosmetic; the server re-checks every call.
 */

export type AuthorizablePrincipal = {
  readonly permissions: ReadonlySet<PermissionKey> | readonly PermissionKey[];
  readonly roleKeys: readonly string[];
  /** Lowest (most authoritative) role level the principal holds. */
  readonly level: number;
};

const holds = (permissions: AuthorizablePrincipal['permissions'], key: PermissionKey): boolean =>
  Array.isArray(permissions)
    ? (permissions as readonly PermissionKey[]).includes(key)
    : (permissions as ReadonlySet<PermissionKey>).has(key);

export const isSuperAdmin = (principal: AuthorizablePrincipal): boolean =>
  principal.roleKeys.includes(SUPER_ADMIN_ROLE_KEY);

export const can = (principal: AuthorizablePrincipal, permission: PermissionKey): boolean =>
  isSuperAdmin(principal) || holds(principal.permissions, permission);

export const canAny = (
  principal: AuthorizablePrincipal,
  permissions: readonly PermissionKey[],
): boolean => permissions.some((permission) => can(principal, permission));

/** Throws a 403 unless the principal holds every listed permission. */
export const assertCan = (
  principal: AuthorizablePrincipal,
  ...permissions: readonly PermissionKey[]
): void => {
  const missing = permissions.filter((permission) => !can(principal, permission));
  if (missing.length > 0) {
    throw new ForbiddenError(undefined, {
      missingPermissions: missing,
      roleKeys: principal.roleKeys,
    });
  }
};

/**
 * Privilege-escalation guard: a principal may only act on accounts and roles
 * at or below its own authority, and never grant a role that outranks it.
 */
export const canActOnLevel = (principal: AuthorizablePrincipal, targetLevel: number): boolean =>
  isSuperAdmin(principal) || principal.level <= targetLevel;

export const assertCanActOnLevel = (
  principal: AuthorizablePrincipal,
  targetLevel: number,
  what = 'that account',
): void => {
  if (!canActOnLevel(principal, targetLevel)) {
    throw new ForbiddenError(`You cannot change ${what}, because it outranks your own role.`, {
      principalLevel: principal.level,
      targetLevel,
    });
  }
};
