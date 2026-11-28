import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { testProviderConnection } from '@/server/payments/test-connection';

/** Checks that a provider accepts the saved secret key. */
export const POST = withStaffApi(['payment.configure'], async ({ request, actor }) =>
  jsonOk(await testProviderConnection(actor, await readJsonBody(request))),
);
