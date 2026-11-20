import { withStaffApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { beginMfaSetup } from '@/server/mfa-service';

export const POST = withStaffApi(
  'authenticated',
  async ({ actor }) => jsonOk(await beginMfaSetup(actor)),
  { allowWithoutMfa: true },
);
