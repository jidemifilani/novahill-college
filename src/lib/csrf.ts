import 'server-only';

import { cookies } from 'next/headers';

import { ForbiddenError } from './api/errors';
import { serverEnv } from './env';
import { safeEqual } from './auth/tokens';

/**
 * CSRF protection in two independent layers (CLAUDE.md section 6):
 *
 * 1. Origin / Host check. A state-changing request must come from APP_URL's
 *    origin, or from the origin implied by this request's own Host header.
 * 2. Double-submit token. A random value lives in a readable cookie and must be
 *    echoed in the `x-csrf-token` header. Another origin cannot read the cookie,
 *    so it cannot forge the header.
 *
 * Session cookies are also SameSite=Lax. All three must fail for a forgery to land.
 */

/** Cookie name fixed by CLAUDE.md section 6. The proxy issues it. */
export const CSRF_COOKIE = 'ecom_csrf';
export const CSRF_HEADER = 'x-csrf-token';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export const isSafeMethod = (method: string): boolean => SAFE_METHODS.has(method.toUpperCase());

const originOf = (value: string | null): string | null => {
  if (!value) return null;
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

/** Throws a 403 when a mutating request did not come from this application. */
export const assertSameOrigin = (request: Request): void => {
  if (isSafeMethod(request.method)) return;

  const configuredOrigin = new URL(serverEnv.APP_URL).origin;
  const host = request.headers.get('host');
  const scheme = serverEnv.APP_URL.startsWith('https') ? 'https' : 'http';
  const hostOrigin = host ? `${scheme}://${host}` : null;

  const actual =
    originOf(request.headers.get('origin')) ?? originOf(request.headers.get('referer'));

  if (actual === null) {
    throw new ForbiddenError(
      'This request was missing its origin, so it was blocked for your safety. Refresh the page and try again.',
    );
  }
  if (actual !== configuredOrigin && actual !== hostOrigin) {
    throw new ForbiddenError(
      'This request came from another website, so it was blocked for your safety.',
    );
  }
};

/** Verifies the double-submit token on a mutating request. */
export const assertCsrfToken = async (request: Request): Promise<void> => {
  if (isSafeMethod(request.method)) return;

  const header = request.headers.get(CSRF_HEADER);
  const cookie = (await cookies()).get(CSRF_COOKIE)?.value ?? null;

  if (!header || !cookie || !safeEqual(header, cookie)) {
    throw new ForbiddenError('Your security token has expired. Refresh the page and try again.');
  }
};
