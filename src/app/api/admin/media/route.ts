import { jsonCreated, jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { PayloadTooLargeError } from '@/lib/request';
import { listMedia, uploadMedia } from '@/server/media-service';

/** The media library, for the page editor's picture picker. */
export const GET = withStaffApi(['content.manage'], async ({ actor }) => {
  const items = await listMedia(actor);
  return jsonOk(
    items.map((item) => ({
      id: item.id,
      src: `/files/${item.fileId}`,
      altText: item.altText,
      credit: item.credit,
      width: item.width,
      height: item.height,
    })),
  );
});

/** One picture per request, so a slow connection never loses a batch. */
export const POST = withStaffApi(['content.manage'], async ({ request, actor }) => {
  if (Number(request.headers.get('content-length') ?? 0) > 9 * 1024 * 1024) {
    throw new PayloadTooLargeError(8 * 1024 * 1024);
  }
  const item = await uploadMedia(actor, await request.formData());
  return jsonCreated({
    id: item.id,
    src: `/files/${item.fileId}`,
    altText: item.altText,
    credit: item.credit,
    width: item.width,
    height: item.height,
  });
});
