import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateNews, archiveNews } from '@/server/content-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(['news.update'], async ({ request, params, actor }) => {
  const updated = await updateNews(
    actor,
    idParam(params, 'News post'),
    await readJsonBody(request),
  );
  return jsonOk({ id: updated.id });
});

export const DELETE = withStaffApi<Params>(['news.delete'], async ({ params, actor }) => {
  await archiveNews(actor, idParam(params, 'News post'));
  return jsonOk({ deleted: true });
});
