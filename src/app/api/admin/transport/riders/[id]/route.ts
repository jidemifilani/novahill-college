import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { removeRider } from '@/server/transport-service';

/** Takes a student (by id) off the school bus. */
export const DELETE = withStaffApi<{ id: string }>(
  ['transport.manage'],
  async ({ params, actor }) => {
    await removeRider(actor, idParam(params, 'Student'));
    return jsonOk({ removed: true });
  },
);
