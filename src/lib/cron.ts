import 'server-only';

import { timingSafeEqual } from 'node:crypto';

import { AppError } from './api/errors';
import { serverEnv } from './env';

/**
 * Scheduled jobs (Vercel Cron, a GitHub Actions schedule, or any external
 * scheduler) call /api/cron/* with `Authorization: Bearer <CRON_SECRET>`.
 * Without a configured secret the jobs refuse to run at all.
 */
export const assertCronRequest = (request: Request): void => {
  const secret = serverEnv.CRON_SECRET;
  if (!secret) {
    throw new AppError('PRECONDITION_FAILED', 503, 'Scheduled jobs are not configured.');
  }
  const header = request.headers.get('authorization') ?? '';
  const expected = Buffer.from(`Bearer ${secret}`);
  const given = Buffer.from(header);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new AppError('UNAUTHENTICATED', 401, 'Not allowed.');
  }
};
