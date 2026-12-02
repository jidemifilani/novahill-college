import 'server-only';

import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';

import { SessionScope } from '@/generated/prisma/enums';

import { db } from '../db';
import { isProduction, serverEnv } from '../env';
import { logger } from '../logger';

import { generateToken, hashToken } from './tokens';

/**
 * DB-backed opaque sessions (CLAUDE.md section 6: not JWT sessions).
 *
 * The cookie holds a random token and the database holds its SHA-256 hash.
 * Sessions have a sliding idle expiry and an absolute ceiling and can be
 * revoked one at a time or all at once. Staff and students use different
 * cookies (HttpOnly, Secure in production, SameSite=Lax) so the two scopes can
 * never stand in for each other.
 */

export const STAFF_SESSION_COOKIE = 'nhc_staff_session';
export const STUDENT_SESSION_COOKIE = 'nhc_student_session';
export const PARENT_SESSION_COOKIE = 'nhc_parent_session';

export const cookieNameFor = (scope: SessionScope): string =>
  scope === SessionScope.STAFF
    ? STAFF_SESSION_COOKIE
    : scope === SessionScope.PARENT
      ? PARENT_SESSION_COOKIE
      : STUDENT_SESSION_COOKIE;

export type SessionPrincipal =
  | { scope: 'STAFF'; userId: string }
  | { scope: 'STUDENT'; studentId: string }
  | { scope: 'PARENT'; guardianId: string };

export type RequestContext = {
  ipAddress?: string | undefined;
  userAgent?: string | undefined;
};

export type CreatedSession = {
  id: string;
  token: string;
  expiresAt: Date;
  /** How long the browser should keep the cookie, when that is not the usual time. */
  keepUntil?: Date;
};

/**
 * A parent may ask to stay signed in on their own phone, so the app on the
 * home screen opens without a password each morning: 30 days without use, 90
 * at most. Off unless they tick it, and never offered to staff or students.
 * Changing the password, "Sign out everywhere" or a paused account ends it.
 */
const STAY_IDLE_SECONDS = 30 * 86_400;
const STAY_CEILING_MS = 90 * 86_400_000;

const idleMs = () => serverEnv.SESSION_IDLE_TIMEOUT_SECONDS * 1000;
const absoluteMs = () => serverEnv.SESSION_ABSOLUTE_TIMEOUT_SECONDS * 1000;

export const createSession = async (
  principal: SessionPrincipal,
  context: RequestContext = {},
  options: { staySignedIn?: boolean } = {},
): Promise<CreatedSession> => {
  const token = generateToken(32);
  const now = Date.now();
  const stay = options.staySignedIn === true && principal.scope === 'PARENT';
  const expiresAt = new Date(now + (stay ? STAY_IDLE_SECONDS * 1000 : idleMs()));
  const absoluteExpiresAt = new Date(now + (stay ? STAY_CEILING_MS : absoluteMs()));

  const session = await db.session.create({
    data: {
      tokenHash: hashToken(token),
      scope: SessionScope[principal.scope],
      userId: principal.scope === 'STAFF' ? principal.userId : null,
      studentId: principal.scope === 'STUDENT' ? principal.studentId : null,
      guardianId: principal.scope === 'PARENT' ? principal.guardianId : null,
      ipAddress: context.ipAddress ?? null,
      userAgent: context.userAgent?.slice(0, 512) ?? null,
      expiresAt,
      absoluteExpiresAt,
      ...(stay ? { idleSeconds: STAY_IDLE_SECONDS } : {}),
    },
    select: { id: true },
  });

  return { id: session.id, token, expiresAt, ...(stay ? { keepUntil: absoluteExpiresAt } : {}) };
};

export type ValidatedSession = {
  sessionId: string;
  userId: string | null;
  studentId: string | null;
  guardianId: string | null;
};

/** Returns null for anything unusable: unknown, revoked, idle or past its ceiling. */
export const validateSessionToken = async (
  token: string,
  scope: SessionScope,
): Promise<ValidatedSession | null> => {
  if (token.length < 16) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      scope: true,
      userId: true,
      studentId: true,
      guardianId: true,
      expiresAt: true,
      absoluteExpiresAt: true,
      idleSeconds: true,
      revokedAt: true,
      lastSeenAt: true,
    },
  });

  if (!session || session.scope !== scope || session.revokedAt) return null;

  const now = new Date();
  if (session.expiresAt <= now || session.absoluteExpiresAt <= now) return null;

  // Slide the idle window at most once a minute, never past the ceiling.
  if (now.getTime() - session.lastSeenAt.getTime() > 60_000) {
    const nextExpiry = new Date(
      Math.min(
        now.getTime() + (session.idleSeconds ? session.idleSeconds * 1000 : idleMs()),
        session.absoluteExpiresAt.getTime(),
      ),
    );
    await db.session
      .update({ where: { id: session.id }, data: { lastSeenAt: now, expiresAt: nextExpiry } })
      .catch((error: unknown) => logger.warn('Failed to refresh session expiry', { error }));
  }

  return {
    sessionId: session.id,
    userId: session.userId,
    studentId: session.studentId,
    guardianId: session.guardianId,
  };
};

export const readSessionToken = async (scope: SessionScope): Promise<string | null> =>
  (await cookies()).get(cookieNameFor(scope))?.value ?? null;

type CookieTarget = Pick<NextResponse['cookies'], 'set'>;

export const setSessionCookie = (
  target: CookieTarget,
  scope: SessionScope,
  token: string,
  expiresAt: Date,
  keepUntil?: Date,
): void => {
  target.set(cookieNameFor(scope), token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    // The cookie outlives the idle window by the absolute ceiling; the server
    // decides validity, the cookie only carries the token.
    expires: keepUntil ?? new Date(expiresAt.getTime() + absoluteMs()),
  });
};

export const clearSessionCookie = (target: CookieTarget, scope: SessionScope): void => {
  target.set(cookieNameFor(scope), '', {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
};

export const revokeSessionByToken = async (token: string, reason: string): Promise<void> => {
  await db.session.updateMany({
    where: { tokenHash: hashToken(token), revokedAt: null },
    data: { revokedAt: new Date(), revokedReason: reason.slice(0, 120) },
  });
};

export const revokeAllSessions = async (
  principal: SessionPrincipal,
  reason: string,
  options?: { exceptSessionId?: string },
): Promise<number> => {
  const result = await db.session.updateMany({
    where: {
      ...(principal.scope === 'STAFF'
        ? { userId: principal.userId }
        : principal.scope === 'PARENT'
          ? { guardianId: principal.guardianId }
          : { studentId: principal.studentId }),
      revokedAt: null,
      ...(options?.exceptSessionId ? { id: { not: options.exceptSessionId } } : {}),
    },
    data: { revokedAt: new Date(), revokedReason: reason.slice(0, 120) },
  });
  return result.count;
};
