import { withStaffApi } from '@/lib/api/handler';
import { jsonOk } from '@/lib/api/responses';
import { readJsonBody } from '@/lib/request';
import { updateOperations } from '@/server/operations-service';

export const PUT = withStaffApi(['setting.update'], async ({ request, actor }) =>
  jsonOk(await updateOperations(actor, await readJsonBody(request))),
);
