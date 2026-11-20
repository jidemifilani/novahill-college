import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { deleteRole } from '@/server/role-service';

type Params = { id: string };

export const DELETE = withStaffApi<Params>(['role.delete'], async ({ params, actor }) => {
  await deleteRole(actor, idParam(params, 'Role'));
  return jsonOk({ deleted: true });
});
