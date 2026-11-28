import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { deleteRoute, saveRoute } from '@/server/transport-service';

export const PATCH = withStaffApi<{ id: string }>(
  ['transport.manage'],
  async ({ request, params, actor }) => {
    const route = await saveRoute(actor, idParam(params, 'Route'), await readJsonBody(request));
    return jsonOk({ id: route.id });
  },
);

export const DELETE = withStaffApi<{ id: string }>(
  ['transport.manage'],
  async ({ params, actor }) => {
    await deleteRoute(actor, idParam(params, 'Route'));
    return jsonOk({ deleted: true });
  },
);
