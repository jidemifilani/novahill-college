import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { unlockUser } from '@/server/user-service';

export const POST = withStaffApi<{ id: string }>(['user.unlock'], async ({ params, actor }) => {
  const result = await unlockUser(actor, idParam(params, 'Staff member'));
  return jsonOk(result ?? { done: true });
});
