import 'server-only';

import type { NextResponse } from 'next/server';

import { isProduction } from '../env';

/** The challenge cookie between the first factor and the code (5 minutes). */
export const MFA_CHALLENGE_COOKIE = 'nhc_mfa_challenge';

type CookieTarget = Pick<NextResponse['cookies'], 'set'>;

export const setMfaChallengeCookie = (target: CookieTarget, token: string, expiresAt: Date) =>
  target.set(MFA_CHALLENGE_COOKIE, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    expires: expiresAt,
  });

export const clearMfaChallengeCookie = (target: CookieTarget) =>
  target.set(MFA_CHALLENGE_COOKIE, '', {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
