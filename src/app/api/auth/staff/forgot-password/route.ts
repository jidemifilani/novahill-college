import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { forgotPasswordSchema } from '@/lib/validation/auth';
import { requestPasswordReset } from '@/server/auth-service';

/** Same reply whether or not the address has an account. */
export const POST = withApi(async ({ request, client }) => {
  const { email } = await parseBody(request, forgotPasswordSchema);
  await requestPasswordReset(email, client);
  return jsonOk({ sent: true });
});
