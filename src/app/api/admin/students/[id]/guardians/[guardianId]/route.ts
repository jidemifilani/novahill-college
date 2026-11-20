import { NotFoundError } from '@/lib/api/errors';
import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { isUuid } from '@/lib/ids';
import { unlinkGuardian } from '@/server/parent-service';

export const DELETE = withStaffApi<{ id: string; guardianId: string }>(
  ['guardian.manage'],
  async ({ params, actor }) => {
    if (!isUuid(params.guardianId)) throw new NotFoundError('Parent');
    await unlinkGuardian(actor, idParam(params, 'Student'), params.guardianId);
    return jsonOk({ unlinked: true });
  },
);
