import type { PermissionKey } from '@/lib/rbac/permissions';

/**
 * The actor handed to every service call. Services never read cookies or the
 * request; the route resolves the principal and passes it down. That keeps
 * services testable: a test builds an actor instead of faking cookies.
 */
export type ServiceActor = {
  id: string;
  label: string;
  permissions: ReadonlySet<PermissionKey> | readonly PermissionKey[];
  roleKeys: readonly string[];
  level: number;
  sessionId?: string | undefined;
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
  requestId?: string | undefined;
};

export const SYSTEM_ACTOR_ID = '00000000-0000-0000-0000-000000000000';

export const SYSTEM_ACTOR: ServiceActor = {
  id: SYSTEM_ACTOR_ID,
  label: 'system',
  permissions: [],
  roleKeys: ['super_admin'],
  level: 0,
};

/** Shape for recordAudit. The system actor has no users row, so its id is null. */
export const auditActorFor = (actor: ServiceActor) => ({
  userId: actor.id === SYSTEM_ACTOR_ID ? null : actor.id,
  label: actor.label,
  type: actor.id === SYSTEM_ACTOR_ID ? ('SYSTEM' as const) : ('USER' as const),
});

/** Request metadata for recordAudit. */
export const auditContextFor = (
  actor: Pick<ServiceActor, 'ipAddress' | 'userAgent' | 'requestId'>,
) => ({
  ipAddress: actor.ipAddress ?? null,
  userAgent: actor.userAgent ?? null,
  requestId: actor.requestId ?? null,
});

export type Paginated<T> = { items: T[]; total: number; page: number; pageSize: number };
