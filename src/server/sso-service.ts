import 'server-only';

import {
  SsoError,
  domainAllowed,
  exchangeCode,
  providerConfig,
  readAuthorizationState,
  verifyIdToken,
  type SsoProvider,
} from '@/lib/auth/oidc';
import type { RequestContext } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { logger } from '@/lib/logger';
import { enforceRateLimit } from '@/lib/rate-limit';
import { SessionScope, UserStatus } from '@/generated/prisma/enums';

import {
  assertStaffNotLockedOut,
  continueStaffSignIn,
  type StaffLoginResult,
} from './auth-service';

/**
 * Completes a staff single sign-on (recommendation 60). The provider proves
 * an email address; everything after that is the normal staff sign-in,
 * including the lockout, the audit trail and two-factor sign-in for those who
 * have it.
 */

const recordFailure = async (identifier: string, reason: string, context: RequestContext) => {
  await db.loginAttempt
    .create({
      data: {
        identifier: identifier.slice(0, 255),
        scope: SessionScope.STAFF,
        successful: false,
        reason,
        ipAddress: context.ipAddress ?? null,
        userAgent: context.userAgent?.slice(0, 512) ?? null,
      },
    })
    .catch((error: unknown) => logger.warn('Failed to record SSO attempt', { error }));
};

export const completeStaffSso = async (
  provider: SsoProvider,
  input: { code: string | null; state: string | null; error: string | null; cookie?: string },
  context: RequestContext,
): Promise<StaffLoginResult & { next: string }> => {
  const config = providerConfig(provider);
  if (!config) throw new SsoError('failed', 'That sign-in option is not switched on.');
  if (input.error) throw new SsoError('cancelled', 'Sign-in was cancelled.');
  if (context.ipAddress) await enforceRateLimit('login-ip', context.ipAddress);

  const state = readAuthorizationState(input.cookie, provider, input.state);
  if (!input.code) throw new SsoError('failed', 'The provider did not return a sign-in code.');

  const idToken = await exchangeCode(config, input.code, state.v);
  const { email } = await verifyIdToken(config, idToken, state.n);

  if (!domainAllowed(email)) {
    await recordFailure(email, `sso_${provider}_domain`, context);
    throw new SsoError('domain', 'That account is not from the school domain.');
  }
  await enforceRateLimit('staff-login', email);
  await assertStaffNotLockedOut(email);

  const user = await db.user.findFirst({
    where: { email, deletedAt: null },
    select: { id: true, email: true, status: true, mustChangePassword: true, mfaEnabledAt: true },
  });
  if (!user) {
    await recordFailure(email, `sso_${provider}_no_account`, context);
    throw new SsoError('no-account', 'There is no staff account for that email.');
  }
  if (user.status === UserStatus.SUSPENDED) {
    await recordFailure(email, `sso_${provider}_suspended`, context);
    throw new SsoError('suspended', 'This staff account is suspended.');
  }

  const result = await continueStaffSignIn(user, context, provider, state.next);
  return { ...result, next: state.next };
};
