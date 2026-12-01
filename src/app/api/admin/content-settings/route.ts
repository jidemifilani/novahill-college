import { withStaffApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { readJsonBody } from '@/lib/request';
import { updateContentSettings } from '@/server/site-settings';

export const PUT = withStaffApi(['content.manage'], async ({ request, actor }) =>
  jsonOk(await updateContentSettings(actor, await readJsonBody(request))),
);
