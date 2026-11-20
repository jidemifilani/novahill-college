import { jsonCreated } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { applicationSchema } from '@/lib/validation/public';
import { submitApplication } from '@/server/application-service';

/** Public: submit an admission application. Rate-limited per IP and per email. */
export const POST = withApi(async ({ request, client }) => {
  const data = await parseBody(request, applicationSchema);
  const result = await submitApplication(data, client);
  return jsonCreated(result);
});
