import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { issueInvoices } from '@/server/billing-service';

export const POST = withStaffApi(['invoice.issue'], async ({ request, actor }) =>
  jsonOk(await issueInvoices(actor, await readJsonBody(request))),
);
