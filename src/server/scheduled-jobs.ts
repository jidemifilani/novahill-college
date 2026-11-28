import 'server-only';

import { logger } from '@/lib/logger';

import { runScheduledBackups } from './backup-service';
import { syncAllClassHistory } from './class-history-service';
import { runRetention } from './privacy-service';
import { SYSTEM_ACTOR } from './types';

/**
 * Jobs the daily schedule runs (03:00 Lagos time via vercel.json). Each job is
 * isolated: one failing job is reported and the rest still run.
 */

type JobResult = { ok: true; result: unknown } | { ok: false; error: string };

const run = async (name: string, job: () => Promise<unknown>): Promise<JobResult> => {
  try {
    return { ok: true, result: await job() };
  } catch (error) {
    logger.error(`Scheduled job failed: ${name}`, { error });
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
};

export const runDailyJobs = async (now = new Date()) => ({
  retention: await run('retention', () => runRetention(SYSTEM_ACTOR, { now, scheduled: true })),
  classHistory: await run('class-history', () => syncAllClassHistory()),
  // Last, so the backup includes everything the other jobs changed.
  backups: await run('backups', () => runScheduledBackups(now)),
});
