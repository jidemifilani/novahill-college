import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateEvent, deleteEvent } from '@/server/content-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(['event.update'], async ({ request, params, actor }) => {
  const updated = await updateEvent(actor, idParam(params, 'Event'), await readJsonBody(request));
  return jsonOk({ id: updated.id });
});

export const DELETE = withStaffApi<Params>(['event.delete'], async ({ params, actor }) => {
  await deleteEvent(actor, idParam(params, 'Event'));
  return jsonOk({ deleted: true });
});
