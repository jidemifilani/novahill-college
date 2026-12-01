import { withStaffApi } from '@/lib/api/handler';
import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { readJsonBody } from '@/lib/request';
import { editMedia } from '@/server/media-service';

/** Crops, turns or adjusts a picture; no edits at all puts the original back. */
export const PUT = withStaffApi<{ id: string }>(
  ['content.manage'],
  async ({ request, params, actor }) => {
    const item = await editMedia(actor, idParam(params, 'Picture'), await readJsonBody(request));
    return jsonOk({
      id: item.id,
      src: `/files/${item.fileId}`,
      width: item.width,
      height: item.height,
      focusX: item.focusX,
      focusY: item.focusY,
    });
  },
);
