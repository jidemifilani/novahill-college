import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { deleteJob, saveJob } from '@/server/careers-service';

export const PATCH = withStaffApi<{ id: string }>(
  ['career.manage'],
  async ({ request, params, actor }) => {
    const job = await saveJob(actor, idParam(params, 'Vacancy'), await readJsonBody(request));
    return jsonOk({ id: job.id, slug: job.slug });
  },
);

export const DELETE = withStaffApi<{ id: string }>(['career.manage'], async ({ params, actor }) => {
  await deleteJob(actor, idParam(params, 'Vacancy'));
  return jsonOk({ deleted: true });
});
