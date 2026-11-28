import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateResultPinSettings } from '@/server/result-pin-service';

/** Whether results need a PIN, what a PIN costs and how many times it works. */
export const PUT = withStaffApi(['result_pin.manage'], async ({ request, actor }) =>
  jsonOk(await updateResultPinSettings(actor, await readJsonBody(request))),
);
