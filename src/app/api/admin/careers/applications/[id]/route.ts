import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateJobApplication } from '@/server/careers-service';

export const PATCH = withStaffApi<{ id: string }>(
  ['career.manage'],
  async ({ request, params, actor }) => {
    const row = await updateJobApplication(
      actor,
      idParam(params, 'Application'),
      await readJsonBody(request),
    );
    return jsonOk({ id: row.id, status: row.status });
  },
);
