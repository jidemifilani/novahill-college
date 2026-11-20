import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { applicationStatusQuerySchema } from '@/lib/validation/public';
import { findApplicationStatus } from '@/server/application-service';

/**
 * Public: look up an application. POST rather than GET so the guardian's email
 * never lands in server logs or browser history as a query string.
 */
export const POST = withApi(async ({ request, client }) => {
  const query = await parseBody(request, applicationStatusQuerySchema);
  return jsonOk(await findApplicationStatus(query.reference, query.guardianEmail, client));
});
