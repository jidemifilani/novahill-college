import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { deleteMedia, updateMedia } from '@/server/media-service';

export const PATCH = withStaffApi<{ id: string }>(['content.manage'], async ({ request, params, actor }) => {
  await updateMedia(actor, idParam(params, 'Picture'), await readJsonBody(request));
  return jsonOk({ saved: true });
});

/** Refused while a page still shows the picture. */
export const DELETE = withStaffApi<{ id: string }>(['content.manage'], async ({ params, actor }) => {
  await deleteMedia(actor, idParam(params, 'Picture'));
  return jsonOk({ deleted: true });
});
