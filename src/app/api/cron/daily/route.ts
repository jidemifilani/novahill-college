import { withApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { assertCronRequest } from '@/lib/cron';
import { runDailyJobs } from '@/server/scheduled-jobs';

/** Backups read every table, so give the nightly run room (Vercel caps this per plan). */
export const maxDuration = 300;

/** Daily maintenance, called by the scheduler with the CRON_SECRET bearer token. */
export const GET = withApi(async ({ request }) => {
  assertCronRequest(request);
  return jsonOk(await runDailyJobs());
});
