import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { idParam } from '@/lib/api/params';
import { readJsonBody } from '@/lib/request';
import { revokeResultPin } from '@/server/result-pin-service';

/** Cancels a PIN: it stops working on the checker and no longer opens the portals. */
export const POST = withStaffApi<{ id: string }>(
  ['result_pin.manage'],
  async ({ request, actor, params }) => {
    await revokeResultPin(actor, idParam(params, 'PIN'), await readJsonBody(request));
    return jsonOk({ revoked: true });
  },
);
