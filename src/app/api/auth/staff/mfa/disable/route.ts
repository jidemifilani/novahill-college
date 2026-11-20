import { withStaffApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { readJsonBody } from '@/lib/request';
import { disableMfa } from '@/server/mfa-service';

export const POST = withStaffApi('authenticated', async ({ request, actor }) => {
  await disableMfa(actor, await readJsonBody(request));
  return jsonOk({ disabled: true });
});
