import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { deleteAlbum, updateAlbum } from '@/server/gallery-service';

export const PATCH = withStaffApi<{ id: string }>(['gallery.manage'], async ({ request, params, actor }) => {
  const album = await updateAlbum(actor, idParam(params, 'Album'), await readJsonBody(request));
  return jsonOk({ id: album.id });
});

export const DELETE = withStaffApi<{ id: string }>(['gallery.manage'], async ({ params, actor }) => {
  await deleteAlbum(actor, idParam(params, 'Album'));
  return jsonOk({ deleted: true });
});
