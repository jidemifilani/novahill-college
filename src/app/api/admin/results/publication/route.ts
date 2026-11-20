import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { setPublication } from '@/server/result-service';

export const POST = withStaffApi(['result.publish'], async ({ request, actor }) =>
  jsonOk(await setPublication(actor, await readJsonBody(request))),
);
