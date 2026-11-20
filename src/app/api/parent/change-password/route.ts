import { jsonOk } from '@/lib/api/responses';
import { withParentApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { changeParentPassword } from '@/server/parent-service';

export const POST = withParentApi(async ({ request, guardian, client }) => {
  await changeParentPassword(guardian, await readJsonBody(request), client);
  return jsonOk({ changed: true });
});
