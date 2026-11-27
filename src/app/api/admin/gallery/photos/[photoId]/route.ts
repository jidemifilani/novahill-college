import { NotFoundError } from '@/lib/api/errors';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { isUuid } from '@/lib/ids';
import { readJsonBody } from '@/lib/request';
import { deletePhoto, updatePhoto } from '@/server/gallery-service';

type Params = { photoId: string };

const photoIdOf = (params: Params) => {
  if (!isUuid(params.photoId)) throw new NotFoundError('Photo');
  return params.photoId;
};

export const PATCH = withStaffApi<Params>(['gallery.manage'], async ({ request, params, actor }) => {
  await updatePhoto(actor, photoIdOf(params), await readJsonBody(request));
  return jsonOk({ saved: true });
});

export const DELETE = withStaffApi<Params>(['gallery.manage'], async ({ params, actor }) => {
  await deletePhoto(actor, photoIdOf(params));
  return jsonOk({ deleted: true });
});
