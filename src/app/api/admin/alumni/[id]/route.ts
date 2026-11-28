import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { deleteAlumni, reviewAlumni } from '@/server/alumni-service';

export const PATCH = withStaffApi<{ id: string }>(
  ['alumni.manage'],
  async ({ request, params, actor }) => {
    const row = await reviewAlumni(
      actor,
      idParam(params, 'Alumni record'),
      await readJsonBody(request),
    );
    return jsonOk({ id: row.id, status: row.status });
  },
);

export const DELETE = withStaffApi<{ id: string }>(['alumni.manage'], async ({ params, actor }) => {
  await deleteAlumni(actor, idParam(params, 'Alumni record'));
  return jsonOk({ deleted: true });
});
