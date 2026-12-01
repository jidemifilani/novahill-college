import { withStaffApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { readJsonBody } from '@/lib/request';
import { updateSiteTheme } from '@/server/site-settings';

export const PUT = withStaffApi(['theme.manage'], async ({ request, actor }) =>
  jsonOk(await updateSiteTheme(actor, await readJsonBody(request))),
);
