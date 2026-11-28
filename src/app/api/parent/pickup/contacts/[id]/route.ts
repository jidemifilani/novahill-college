import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withParentApi } from '@/lib/api/handler';
import { revokePickupByParent } from '@/server/pickup-service';

export const DELETE = withParentApi<{ id: string }>(async ({ params, guardian }) => {
  await revokePickupByParent(guardian, idParam(params, 'Pickup contact'));
  return jsonOk({ removed: true });
});
