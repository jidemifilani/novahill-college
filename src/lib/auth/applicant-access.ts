import 'server-only';

import { timingSafeEqual } from 'node:crypto';

import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';

import { isProduction, serverEnv } from '../env';

import { keyedHash } from './secret-box';

/**
 * Short-lived access to one application, granted after the parent proves the
 * reference and email on the status checker. The cookie holds
 * `<applicationId>.<expiry>.<signature>`; the signature is a keyed hash, so it
 * cannot be forged or moved to another application. Two hours, then the
 * parent checks the status again.
 */

export const APPLICANT_COOKIE = 'nhc_applicant';
const TTL_MS = 2 * 60 * 60 * 1000;
const PURPOSE = 'applicant-access';

const sign = (applicationId: string, expires: number) =>
  keyedHash(`${applicationId}.${expires}`, serverEnv.AUTH_SECRET, PURPOSE);

type CookieTarget = Pick<NextResponse['cookies'], 'set'>;

export const grantApplicantAccess = (target: CookieTarget, applicationId: string) => {
  const expires = Date.now() + TTL_MS;
  target.set(APPLICANT_COOKIE, `${applicationId}.${expires}.${sign(applicationId, expires)}`, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    expires: new Date(expires),
  });
};

export const clearApplicantAccess = (target: CookieTarget) =>
  target.set(APPLICANT_COOKIE, '', {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });

/** The application this browser may act on, or null. */
export const readApplicantAccess = (value: string | undefined | null): string | null => {
  if (!value) return null;
  const [applicationId, expiresText, signature] = value.split('.');
  const expires = Number(expiresText);
  if (!applicationId || !signature || !Number.isFinite(expires) || expires < Date.now())
    return null;
  const expected = Buffer.from(sign(applicationId, expires));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return applicationId;
};

export const currentApplicantId = async (): Promise<string | null> =>
  readApplicantAccess((await cookies()).get(APPLICANT_COOKIE)?.value);
