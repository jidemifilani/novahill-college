import { withStaffApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { readJsonBody } from '@/lib/request';
import { confirmMfaSetup } from '@/server/mfa-service';

export const POST = withStaffApi(
  'authenticated',
  async ({ request, actor }) => jsonOk(await confirmMfaSetup(actor, await readJsonBody(request))),
  { allowWithoutMfa: true },
);
