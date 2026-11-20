import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { voidInvoice } from '@/server/billing-service';

export const POST = withStaffApi<{ id: string }>(
  ['invoice.issue'],
  async ({ request, params, actor }) => {
    await voidInvoice(actor, idParam(params, 'Invoice'), await readJsonBody(request));
    return jsonOk({ voided: true });
  },
);
