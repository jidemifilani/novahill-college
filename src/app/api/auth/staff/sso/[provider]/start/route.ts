import { NextResponse, type NextRequest } from 'next/server';

import { SSO_STATE_COOKIE, createAuthorizationRequest, providerConfig } from '@/lib/auth/oidc';
import { isProduction, serverEnv } from '@/lib/env';
import { safeNext } from '@/lib/safe-next';

/** Sends the browser to Microsoft or Google with state, nonce and PKCE. */
export const GET = async (
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
) => {
  const { provider } = await params;
  const config = providerConfig(provider);
  const base = serverEnv.APP_URL.replace(/\/$/, '');
  if (!config) return NextResponse.redirect(`${base}/staff/login?sso=unavailable`);

  const next = safeNext(request.nextUrl.searchParams.get('next') ?? undefined, '/admin');
  const { url, cookie, expiresAt } = createAuthorizationRequest(config, next);
  const response = NextResponse.redirect(url);
  response.cookies.set(SSO_STATE_COOKIE, cookie, {
    httpOnly: true,
    secure: isProduction,
    // Lax, so the cookie comes back on the provider's top-level redirect.
    sameSite: 'lax',
    path: '/api/auth/staff/sso',
    expires: expiresAt,
  });
  response.headers.set('Cache-Control', 'no-store');
  return response;
};
