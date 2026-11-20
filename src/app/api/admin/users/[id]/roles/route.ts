import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { setUserRoles } from '@/server/user-service';

export const PUT = withStaffApi<{ id: string }>(
  ['user.assign_roles'],
  async ({ request, params, actor }) => {
    const result = await setUserRoles(
      actor,
      idParam(params, 'Staff member'),
      await readJsonBody(request),
    );
    return jsonOk(result ?? { done: true });
  },
);
