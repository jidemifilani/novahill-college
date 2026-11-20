import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { resetUserMfa } from '@/server/mfa-service';

export const POST = withStaffApi<{ id: string }>(['user.reset_mfa'], async ({ params, actor }) => {
  await resetUserMfa(actor, idParam(params, 'Staff member'));
  return jsonOk({ reset: true });
});
