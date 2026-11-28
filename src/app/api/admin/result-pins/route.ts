import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { issueResultPin } from '@/server/result-pin-service';

/** Issues a PIN (cash at the bursary, a scholarship, a replacement). Returned once. */
export const POST = withStaffApi(['result_pin.manage'], async ({ request, actor }) =>
  jsonCreated(await issueResultPin(actor, await readJsonBody(request))),
);
