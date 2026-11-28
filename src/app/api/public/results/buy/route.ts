import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { startResultPinPurchase } from '@/server/payment-service';

/** Starts checkout for one result PIN (admission number and surname must match). */
export const POST = withApi(async ({ request, client }) =>
  jsonOk(await startResultPinPurchase(await readJsonBody(request), client)),
);
