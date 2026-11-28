import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { unsubscribe } from '@/server/newsletter-service';

export const POST = withApi(async ({ request }) => {
  await unsubscribe(await readJsonBody(request));
  return jsonOk({ unsubscribed: true });
});
