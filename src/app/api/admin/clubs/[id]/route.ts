import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { deleteClub, saveClub } from '@/server/club-service';

export const PATCH = withStaffApi<{ id: string }>(
  ['club.manage'],
  async ({ request, params, actor }) => {
    const club = await saveClub(actor, idParam(params, 'Club'), await readJsonBody(request));
    return jsonOk({ id: club.id });
  },
);

export const DELETE = withStaffApi<{ id: string }>(['club.manage'], async ({ params, actor }) => {
  await deleteClub(actor, idParam(params, 'Club'));
  return jsonOk({ deleted: true });
});
