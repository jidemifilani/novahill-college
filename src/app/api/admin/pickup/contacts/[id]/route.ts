import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { revokePickupByStaff } from '@/server/pickup-service';

export const DELETE = withStaffApi<{ id: string }>(['pickup.manage'], async ({ params, actor }) => {
  await revokePickupByStaff(actor, idParam(params, 'Pickup contact'));
  return jsonOk({ removed: true });
});
