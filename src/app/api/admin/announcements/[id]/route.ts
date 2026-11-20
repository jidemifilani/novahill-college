import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateAnnouncement, deleteAnnouncement } from '@/server/announcement-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(
  ['announcement.update'],
  async ({ request, params, actor }) => {
    const updated = await updateAnnouncement(
      actor,
      idParam(params, 'Announcement'),
      await readJsonBody(request),
    );
    return jsonOk({ id: updated.id });
  },
);

export const DELETE = withStaffApi<Params>(['announcement.delete'], async ({ params, actor }) => {
  await deleteAnnouncement(actor, idParam(params, 'Announcement'));
  return jsonOk({ deleted: true });
});
