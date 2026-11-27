import { idParam } from '@/lib/api/params';
import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { PayloadTooLargeError } from '@/lib/request';
import { uploadPhoto } from '@/server/gallery-service';

/** One photo per request, so a slow connection never loses a whole batch. */
export const POST = withStaffApi<{ id: string }>(['gallery.manage'], async ({ request, params, actor }) => {
  if (Number(request.headers.get('content-length') ?? 0) > 9 * 1024 * 1024) {
    throw new PayloadTooLargeError(8 * 1024 * 1024);
  }
  const photo = await uploadPhoto(actor, idParam(params, 'Album'), await request.formData());
  return jsonCreated({ id: photo.id });
});
