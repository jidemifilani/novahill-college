import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveScoreSheet } from '@/server/result-service';

/**
 * Saves a score sheet. The wrapper only requires a signed-in staff member;
 * the service decides between `result.enter_any` and an assignment-scoped
 * `result.enter`, because that rule depends on the class and subject.
 */
export const PUT = withStaffApi('authenticated', async ({ request, actor }) =>
  jsonOk(await saveScoreSheet(actor, await readJsonBody(request))),
);
