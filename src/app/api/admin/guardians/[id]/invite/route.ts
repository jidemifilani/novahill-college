import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { resendGuardianInvite } from '@/server/parent-service';

export const POST = withStaffApi<{ id: string }>(['guardian.manage'], async ({ params, actor }) => {
  await resendGuardianInvite(actor, idParam(params, 'Parent'));
  return jsonOk({ sent: true });
});
