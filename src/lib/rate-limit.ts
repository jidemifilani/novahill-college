import 'server-only';

import { RateLimitError } from './api/errors';
import { db } from './db';
import { serverEnv } from './env';
import { logger } from './logger';

/**
 * Fixed-window rate limiting backed by Postgres (CLAUDE.md section 6).
 *
 * Each hit is one atomic `INSERT ... ON CONFLICT DO UPDATE`, so concurrent
 * requests cannot race past the limit, and the limit holds across every server
 * instance because the counter lives in the database.
 */

export type RateLimitBucket =
  | 'staff-login'
  | 'student-login'
  | 'login-ip'
  | 'login-fail'
  | 'password-forgot'
  | 'password-reset'
  | 'application-submit'
  | 'application-status'
  | 'contact-submit'
  | 'staff-write'
  | 'student-write'
  | 'parent-login'
  | 'parent-write'
  | 'mfa-verify'
  | 'payment-init'
  | 'result-check'
  | 'backup-create'
  | 'step-up'
  | 'payment-test'
  | 'public-form'
  | 'public-upload'
  | 'whatsapp-inbound'
  | 'whatsapp-code'
  | 'whatsapp-code-send'
  | 'whatsapp-ai'
  | 'error-alert';

export type RateLimitRule = { limit: number; windowSeconds: number };

export const RATE_LIMITS: Record<RateLimitBucket, RateLimitRule> = {
  'staff-login': { limit: 10, windowSeconds: 300 },
  'student-login': { limit: 10, windowSeconds: 300 },
  'login-ip': { limit: 40, windowSeconds: 300 },
  // The lockout itself: N failed passwords inside the lockout window.
  'login-fail': {
    limit: serverEnv.LOGIN_MAX_ATTEMPTS,
    windowSeconds: serverEnv.LOGIN_LOCKOUT_SECONDS,
  },
  'password-forgot': { limit: 5, windowSeconds: 900 },
  'password-reset': { limit: 10, windowSeconds: 900 },
  'application-submit': { limit: 5, windowSeconds: 3600 },
  'application-status': { limit: 20, windowSeconds: 900 },
  'contact-submit': { limit: 5, windowSeconds: 900 },
  'staff-write': { limit: 240, windowSeconds: 300 },
  'student-write': { limit: 30, windowSeconds: 300 },
  'parent-login': { limit: 10, windowSeconds: 300 },
  'parent-write': { limit: 40, windowSeconds: 300 },
  // Six-digit codes: few guesses per window, on top of the sign-in lockout.
  'mfa-verify': { limit: 5, windowSeconds: 300 },
  'payment-init': { limit: 10, windowSeconds: 600 },
  // The public result checker: per address and per admission number.
  'result-check': { limit: 12, windowSeconds: 900 },
  // Each backup is a full copy of the database: a few an hour is plenty.
  'backup-create': { limit: 4, windowSeconds: 3600 },
  // Wrong passwords when re-confirming a sensitive change (payment keys).
  'step-up': { limit: 5, windowSeconds: 900 },
  'payment-test': { limit: 10, windowSeconds: 600 },
  // Alumni sign-up, job applications, safeguarding concerns, newsletter sign-up.
  'public-form': { limit: 8, windowSeconds: 900 },
  'public-upload': { limit: 12, windowSeconds: 900 },
  // The WhatsApp bot, per chat: messages answered, code guesses, codes sent, AI answers.
  'whatsapp-inbound': { limit: 40, windowSeconds: 300 },
  'whatsapp-code': { limit: 5, windowSeconds: 900 },
  'whatsapp-code-send': { limit: 3, windowSeconds: 900 },
  'whatsapp-ai': { limit: 20, windowSeconds: 86_400 },
  // One alert per distinct error per window, so an outage cannot flood inboxes.
  'error-alert': { limit: 1, windowSeconds: 900 },
};

export type RateLimitResult = {
  allowed: boolean;
  count: number;
  limit: number;
  retryAfter: number;
};

type CounterRow = { count: number; expiresAt: Date };

const keyFor = (bucket: RateLimitBucket, identifier: string): string =>
  `${bucket}:${identifier}`.slice(0, 255);

/**
 * Consumes one unit. If the database is unreachable the request is allowed and
 * the failure logged: a limiter that fails closed would turn a database blip
 * into an outage of every sign-in page.
 */
export const consumeRateLimit = async (
  bucket: RateLimitBucket,
  identifier: string,
): Promise<RateLimitResult> => {
  const rule = RATE_LIMITS[bucket];
  const key = keyFor(bucket, identifier);
  const expiresAt = new Date(Date.now() + rule.windowSeconds * 1000);

  try {
    const rows = await db.$queryRaw<CounterRow[]>`
      INSERT INTO rate_limit_counters ("key", "count", "windowStart", "expiresAt")
      VALUES (${key}, 1, now(), ${expiresAt})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN rate_limit_counters."expiresAt" <= now() THEN 1
                       ELSE rate_limit_counters."count" + 1 END,
        "windowStart" = CASE WHEN rate_limit_counters."expiresAt" <= now() THEN now()
                             ELSE rate_limit_counters."windowStart" END,
        "expiresAt" = CASE WHEN rate_limit_counters."expiresAt" <= now() THEN ${expiresAt}
                           ELSE rate_limit_counters."expiresAt" END
      RETURNING "count", "expiresAt"
    `;
    const row = rows[0];
    if (!row) return { allowed: true, count: 1, limit: rule.limit, retryAfter: 0 };
    return {
      allowed: row.count <= rule.limit,
      count: row.count,
      limit: rule.limit,
      retryAfter: Math.max(1, Math.ceil((row.expiresAt.getTime() - Date.now()) / 1000)),
    };
  } catch (error) {
    logger.error('Rate limiter unavailable; allowing request', { bucket, error });
    return { allowed: true, count: 0, limit: rule.limit, retryAfter: 0 };
  }
};

/** Reads a bucket without consuming it. */
export const peekRateLimit = async (
  bucket: RateLimitBucket,
  identifier: string,
): Promise<RateLimitResult> => {
  const rule = RATE_LIMITS[bucket];
  try {
    const row = await db.rateLimitCounter.findUnique({
      where: { key: keyFor(bucket, identifier) },
      select: { count: true, expiresAt: true },
    });
    if (!row || row.expiresAt <= new Date()) {
      return { allowed: true, count: 0, limit: rule.limit, retryAfter: 0 };
    }
    return {
      allowed: row.count < rule.limit,
      count: row.count,
      limit: rule.limit,
      retryAfter: Math.max(1, Math.ceil((row.expiresAt.getTime() - Date.now()) / 1000)),
    };
  } catch (error) {
    logger.error('Rate limiter unavailable; allowing request', { bucket, error });
    return { allowed: true, count: 0, limit: rule.limit, retryAfter: 0 };
  }
};

/** Consumes a unit and throws a 429 when the bucket is exhausted. */
export const enforceRateLimit = async (
  bucket: RateLimitBucket,
  identifier: string,
): Promise<void> => {
  const result = await consumeRateLimit(bucket, identifier);
  if (!result.allowed) throw new RateLimitError(result.retryAfter);
};

export const resetRateLimit = async (
  bucket: RateLimitBucket,
  identifier: string,
): Promise<void> => {
  await db.rateLimitCounter
    .deleteMany({ where: { key: keyFor(bucket, identifier) } })
    .catch(() => undefined);
};
