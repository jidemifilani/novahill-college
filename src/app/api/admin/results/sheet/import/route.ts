import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { importScores } from '@/server/import-service';

/** The score sheet's own rules apply: assigned teacher or result.enter_any, and not published. */
export const POST = withStaffApi('authenticated', async ({ request, actor }) =>
  jsonOk(await importScores(actor, await readJsonBody(request, 600_000))),
);
