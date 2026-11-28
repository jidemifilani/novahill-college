import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateConcern } from '@/server/safeguarding-service';

export const PATCH = withStaffApi<{ id: string }>(
  ['safeguarding.manage'],
  async ({ request, params, actor }) => {
    const row = await updateConcern(actor, idParam(params, 'Concern'), await readJsonBody(request));
    return jsonOk({ id: row.id, status: row.status });
  },
);
