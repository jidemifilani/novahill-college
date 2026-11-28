import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { issueFeesPaidPins } from '@/server/result-pin-service';

/** Free PINs for every fully paid invoice of a term that has none yet. */
export const POST = withStaffApi(['result_pin.manage'], async ({ request, actor }) =>
  jsonOk(await issueFeesPaidPins(actor, await readJsonBody(request))),
);
