import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveRoute } from '@/server/transport-service';

export const POST = withStaffApi(['transport.manage'], async ({ request, actor }) => {
  const route = await saveRoute(actor, null, await readJsonBody(request));
  return jsonCreated({ id: route.id });
});
