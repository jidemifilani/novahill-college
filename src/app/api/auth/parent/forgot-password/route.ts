import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { forgotPasswordSchema } from '@/lib/validation/auth';
import { requestParentReset } from '@/server/parent-service';

/** Same answer whether or not the email has an account. */
export const POST = withApi(async ({ request, client }) => {
  const input = await parseBody(request, forgotPasswordSchema);
  await requestParentReset(input.email, client);
  return jsonOk({ sent: true });
});
