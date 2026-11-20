import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { revokeUserSessions } from '@/server/user-service';

export const POST = withStaffApi<{ id: string }>(
  ['user.revoke_sessions'],
  async ({ params, actor }) => {
    const result = await revokeUserSessions(actor, idParam(params, 'Staff member'));
    return jsonOk(result ?? { done: true });
  },
);
