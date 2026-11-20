import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { resetPasswordSchema } from '@/lib/validation/auth';
import { resetPassword } from '@/server/auth-service';

export const POST = withApi(async ({ request, client }) => {
  const input = await parseBody(request, resetPasswordSchema);
  await resetPassword({ token: input.token, password: input.password }, client);
  return jsonOk({ reset: true });
});
