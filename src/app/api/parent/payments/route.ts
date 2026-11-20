import { jsonOk } from '@/lib/api/responses';
import { withParentApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { startFeePayment } from '@/server/payment-service';

/** Starts online checkout for all or part of a child's invoice. */
export const POST = withParentApi(async ({ request, guardian }) =>
  jsonOk(await startFeePayment(guardian, await readJsonBody(request))),
);
