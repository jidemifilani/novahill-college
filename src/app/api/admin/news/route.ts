import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createNews } from '@/server/content-service';

export const POST = withStaffApi(['news.create'], async ({ request, actor }) => {
  const created = await createNews(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
