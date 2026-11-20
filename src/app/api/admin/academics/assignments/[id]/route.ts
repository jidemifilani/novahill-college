import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { removeAssignment } from '@/server/academic-service';

type Params = { id: string };

export const DELETE = withStaffApi<Params>(['assignment.manage'], async ({ params, actor }) => {
  await removeAssignment(actor, idParam(params, 'Assignment'));
  return jsonOk({ deleted: true });
});
