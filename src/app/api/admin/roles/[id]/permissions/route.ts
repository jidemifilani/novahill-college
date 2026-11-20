import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateRolePermissions } from '@/server/role-service';

export const PUT = withStaffApi<{ id: string }>(
  ['role.update'],
  async ({ request, params, actor }) => {
    const result = await updateRolePermissions(
      actor,
      idParam(params, 'Role'),
      await readJsonBody(request),
    );
    return jsonOk(result ?? { done: true });
  },
);
