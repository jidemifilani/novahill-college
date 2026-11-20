import { withStaffApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { readJsonBody } from '@/lib/request';
import { regenerateRecoveryCodes } from '@/server/mfa-service';

export const POST = withStaffApi('authenticated', async ({ request, actor }) =>
  jsonOk(await regenerateRecoveryCodes(actor, await readJsonBody(request))),
);
