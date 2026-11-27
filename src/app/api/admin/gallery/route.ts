import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createAlbum } from '@/server/gallery-service';

export const POST = withStaffApi(['gallery.manage'], async ({ request, actor }) => {
  const album = await createAlbum(actor, await readJsonBody(request));
  return jsonCreated({ id: album.id });
});
