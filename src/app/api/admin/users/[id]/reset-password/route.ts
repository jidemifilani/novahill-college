import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { forcePasswordReset } from '@/server/user-service';

export const POST = withStaffApi<{ id: string }>(
  ['user.reset_password'],
  async ({ params, actor }) => {
    const result = await forcePasswordReset(actor, idParam(params, 'Staff member'));
    return jsonOk(result ?? { done: true });
  },
);
