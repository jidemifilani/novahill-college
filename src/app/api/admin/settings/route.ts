import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateSchoolProfile } from '@/server/settings-service';

export const PUT = withStaffApi(['setting.update'], async ({ request, actor }) =>
  jsonOk(await updateSchoolProfile(actor, await readJsonBody(request))),
);
