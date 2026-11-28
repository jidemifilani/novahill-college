import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { savePaymentSettings } from '@/server/payments/settings';

/** Saves the online payment settings. Needs the admin's password; see the service. */
export const PUT = withStaffApi(['payment.configure'], async ({ request, actor }) =>
  jsonOk(await savePaymentSettings(actor, await readJsonBody(request))),
);
