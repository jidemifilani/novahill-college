import { jsonOk } from '@/lib/api/responses';
import { withParentApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { startParentResultPinPurchase } from '@/server/payment-service';

/** Starts checkout for a result PIN for one of the parent's own children. */
export const POST = withParentApi(async ({ request, guardian }) =>
  jsonOk(await startParentResultPinPurchase(guardian, await readJsonBody(request))),
);
