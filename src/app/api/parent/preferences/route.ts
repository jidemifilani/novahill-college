import { jsonOk } from '@/lib/api/responses';
import { withParentApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateParentPreferences } from '@/server/parent-service';

export const PUT = withParentApi(async ({ request, guardian, client }) => {
  await updateParentPreferences(guardian, await readJsonBody(request), client);
  return jsonOk({ saved: true });
});
