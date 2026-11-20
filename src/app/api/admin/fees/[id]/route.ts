import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateFee, deleteFee } from '@/server/fee-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(['fee.manage'], async ({ request, params, actor }) => {
  const updated = await updateFee(actor, idParam(params, 'Fee item'), await readJsonBody(request));
  return jsonOk({ id: updated.id });
});

export const DELETE = withStaffApi<Params>(['fee.manage'], async ({ params, actor }) => {
  await deleteFee(actor, idParam(params, 'Fee item'));
  return jsonOk({ deleted: true });
});
