import { NextResponse, type NextRequest } from 'next/server';

import { isAppError } from '@/lib/api/errors';
import { setMfaChallengeCookie } from '@/lib/auth/mfa-cookie';
import { SSO_STATE_COOKIE, SsoError, type SsoProvider } from '@/lib/auth/oidc';
import { setSessionCookie } from '@/lib/auth/session';
import { isProduction, serverEnv } from '@/lib/env';
import { logger } from '@/lib/logger';
import { reportError } from '@/lib/monitoring/error-reporter';
import { getClientInfo } from '@/lib/request';
import { SessionScope } from '@/generated/prisma/enums';
import { completeStaffSso } from '@/server/sso-service';

/**
 * The provider redirects here. Every outcome is a redirect: into the staff
 * area, to the two-factor step, or back to sign-in with a reason the page
 * explains in words.
 */
export const GET = async (
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) => {
  const { provider } = await params;
  const base = serverEnv.APP_URL.replace(/\/$/, '');
  const query = request.nextUrl.searchParams;
  const client = getClientInfo(request);

  let response: NextResponse;
  try {
    if (provider !== 'microsoft' && provider !== 'google') throw new SsoError('failed', 'Unknown');
    const result = await completeStaffSso(
      provider as SsoProvider,
      {
        code: query.get('code'),
        state: query.get('state'),
        error: query.get('error'),
        ...(request.cookies.get(SSO_STATE_COOKIE)?.value
          ? { cookie: request.cookies.get(SSO_STATE_COOKIE)?.value as string }
          : {}),
      },
      client,
    );
    if (result.kind === 'mfa') {
      response = NextResponse.redirect(`${base}/staff/verify`);
      setMfaChallengeCookie(response.cookies, result.challenge.token, result.challenge.expiresAt);
    } else {
      response = NextResponse.redirect(
        `${base}${result.mustChangePassword ? '/staff/change-password' : result.next}`,
      );
      setSessionCookie(
        response.cookies,
        SessionScope.STAFF,
        result.session.token,
        result.session.expiresAt,
      );
    }
  } catch (error) {
    let reason = 'failed';
    if (error instanceof SsoError) {
      reason = error.reason;
      logger.info('Staff SSO refused', { provider, reason, message: error.message });
    } else if (isAppError(error) && error.status === 429) {
      reason = 'locked';
    } else {
      void reportError(error, { path: request.nextUrl.pathname, method: 'GET', kind: 'sso' });
    }
    response = NextResponse.redirect(`${base}/staff/login?sso=${reason}`);
  }

  // The state is single-use whatever happened.
  response.cookies.set(SSO_STATE_COOKIE, '', {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/api/auth/staff/sso',
    maxAge: 0,
  });
  response.headers.set('Cache-Control', 'no-store');
  return response;
};
