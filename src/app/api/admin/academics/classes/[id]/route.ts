import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateClass } from '@/server/academic-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(['class.manage'], async ({ request, params, actor }) => {
  const updated = await updateClass(actor, idParam(params, 'Class'), await readJsonBody(request));
  return jsonOk({ id: updated.id });
});
