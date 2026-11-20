import { withStaffApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { runRetention } from '@/server/privacy-service';

export const POST = withStaffApi(['privacy.manage'], async ({ actor }) =>
  jsonOk(await runRetention(actor)),
);
