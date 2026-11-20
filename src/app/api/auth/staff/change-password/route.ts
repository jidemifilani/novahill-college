import { jsonOk } from '@/lib/api/responses';
import { parseBody, withStaffApi } from '@/lib/api/handler';
import { changePasswordSchema } from '@/lib/validation/auth';
import { changeStaffPassword } from '@/server/auth-service';

export const POST = withStaffApi(
  'authenticated',
  async ({ request, client, user }) => {
    const input = await parseBody(request, changePasswordSchema);
    await changeStaffPassword(user.id, user.sessionId, input, client);
    return jsonOk({ changed: true });
  },
  // A first-time password change comes before two-factor set-up.
  { allowWithoutMfa: true },
);
