import { withApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { assertCronRequest } from '@/lib/cron';
import { runDailyJobs } from '@/server/scheduled-jobs';

/** Daily maintenance, called by the scheduler with the CRON_SECRET bearer token. */
export const GET = withApi(async ({ request }) => {
  assertCronRequest(request);
  return jsonOk(await runDailyJobs());
});
