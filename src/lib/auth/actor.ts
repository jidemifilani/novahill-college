import 'server-only';

import { headers } from 'next/headers';

import type { ServiceActor } from '@/server/types';

import type { CurrentUser } from './current-user';

/**
 * Builds a ServiceActor for server components (pages), where there is no
 * Request object. Pages only read, so request metadata matters little, but
 * reads that write an audit entry (exports) still get the IP.
 */
export const actorFromUser = (user: CurrentUser): ServiceActor => ({
  id: user.id,
  label: user.email,
  permissions: user.permissions,
  roleKeys: user.roleKeys,
  level: user.level,
  sessionId: user.sessionId,
});

export const actorWithRequest = async (user: CurrentUser): Promise<ServiceActor> => {
  const list = await headers();
  return {
    ...actorFromUser(user),
    ipAddress: list.get('x-forwarded-for')?.split(',')[0]?.trim().slice(0, 64) ?? undefined,
    userAgent: list.get('user-agent')?.slice(0, 512) ?? undefined,
  };
};
