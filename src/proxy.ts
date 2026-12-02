import { NextResponse, type NextRequest } from 'next/server';

import { analyticsConfig } from '@/lib/analytics-config';

/**
 * Request proxy (Next 16 renamed `middleware.ts` to `proxy.ts`).
 *
 * Three cheap jobs, no database access:
 *  1. A per-request Content-Security-Policy with a script nonce.
 *  2. The double-submit CSRF cookie for visitors who do not have one yet.
 *  3. A redirect to the right sign-in page when a protected area is opened
 *     without its session cookie, so nobody sees a flash of the app shell.
 *
 * This is NOT the authorization boundary. The cookie's presence is all that is
 * checked here; every layout and API route validates the session against the
 * database and checks permissions itself.
 */

const STAFF_COOKIE = 'nhc_staff_session';
const STUDENT_COOKIE = 'nhc_student_session';
const PARENT_COOKIE = 'nhc_parent_session';
/** Parent pages anyone may open: signing in, activating and resetting. */
const PARENT_PUBLIC = [
  '/parent/login',
  '/parent/activate',
  '/parent/forgot-password',
  '/parent/reset-password',
];
const CSRF_COOKIE = 'ecom_csrf';

const startsWith = (pathname: string, prefix: string) =>
  pathname === prefix || pathname.startsWith(`${prefix}/`);

// Plausible posts page views to its own origin (src/lib/analytics-config.ts).
const analytics = analyticsConfig(process.env.PLAUSIBLE_DOMAIN, process.env.PLAUSIBLE_SCRIPT_URL);

const buildCsp = (nonce: string, isDev: boolean): string =>
  [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Next inlines critical CSS and Recharts sets inline styles. Styles cannot
    // run code, and scripts stay nonce-locked.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self'${analytics ? ` ${analytics.origin}` : ''}`,
    "media-src 'self'",
    // The campus tour plays from YouTube's privacy-enhanced domain, only after a click.
    'frame-src https://www.youtube-nocookie.com',
    "worker-src 'self'",
    "manifest-src 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "object-src 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');

const redirectTo = (request: NextRequest, pathname: string, keepNext: boolean) => {
  const url = request.nextUrl.clone();
  const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
  url.pathname = pathname;
  url.search = '';
  // Only a relative path is carried, so this cannot become an open redirect.
  if (keepNext) url.searchParams.set('next', next);
  return NextResponse.redirect(url);
};

export const proxy = (request: NextRequest): NextResponse => {
  const { pathname } = request.nextUrl;
  const isDev = process.env.NODE_ENV !== 'production';
  const hasStaff = request.cookies.has(STAFF_COOKIE);
  const hasStudent = request.cookies.has(STUDENT_COOKIE);
  const hasParent = request.cookies.has(PARENT_COOKIE);

  // Only "no cookie, so sign in". The other way round, a cookie alone must
  // never send someone away from a sign-in page: an expired or ended session
  // still has its cookie, and the page would send them straight back, for
  // ever. The sign-in pages check the session itself (redirectIfSignedIn).
  if (startsWith(pathname, '/admin') && !hasStaff) return redirectTo(request, '/staff/login', true);
  if (startsWith(pathname, '/portal') && pathname !== '/portal/login' && !hasStudent) {
    return redirectTo(request, '/portal/login', true);
  }
  if (startsWith(pathname, '/parent') && !PARENT_PUBLIC.includes(pathname) && !hasParent) {
    return redirectTo(request, '/parent/login', true);
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, isDev);

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);

  if (!request.cookies.has(CSRF_COOKIE)) {
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const token = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    response.cookies.set(CSRF_COOKIE, token, {
      // Readable by page scripts on purpose: it is echoed in x-csrf-token. It
      // is not a credential on its own.
      httpOnly: false,
      secure: !isDev,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 12,
    });
  }

  return response;
};

export const config = {
  matcher: [
    {
      source:
        '/((?!_next/static|_next/image|favicon.ico|app-icon|app-manifest|sw.js|manifest.webmanifest|robots.txt|sitemap.xml).*)',
      missing: [{ type: 'header', key: 'next-router-prefetch' }],
    },
  ],
};
