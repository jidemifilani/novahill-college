import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { confirmSubscription } from '@/server/newsletter-service';

/** A POST, not the link itself, so email scanners cannot confirm on someone's behalf. */
export const POST = withApi(async ({ request }) => {
  await confirmSubscription(await readJsonBody(request));
  return jsonOk({ confirmed: true });
});
