import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { sendFeeReminders } from '@/server/billing-service';

export const POST = withStaffApi(['invoice.issue'], async ({ request, actor }) =>
  jsonOk(await sendFeeReminders(actor, await readJsonBody(request))),
);
