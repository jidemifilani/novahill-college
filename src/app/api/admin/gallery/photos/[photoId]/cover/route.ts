import { NotFoundError } from '@/lib/api/errors';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { isUuid } from '@/lib/ids';
import { setAlbumCover } from '@/server/gallery-service';

export const POST = withStaffApi<{ photoId: string }>(['gallery.manage'], async ({ params, actor }) => {
  if (!isUuid(params.photoId)) throw new NotFoundError('Photo');
  await setAlbumCover(actor, params.photoId);
  return jsonOk({ cover: true });
});
