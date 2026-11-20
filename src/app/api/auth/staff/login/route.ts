import { z } from 'zod';

import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { setSessionCookie } from '@/lib/auth/session';
import { safeNext } from '@/lib/safe-next';
import { staffLoginSchema } from '@/lib/validation/auth';
import { SessionScope } from '@/generated/prisma/enums';
import { authenticateStaff } from '@/server/auth-service';

const bodySchema = staffLoginSchema.extend({ next: z.string().max(500).optional() });

export const POST = withApi(async ({ request, client }) => {
  const input = await parseBody(request, bodySchema);
  const result = await authenticateStaff(input, client);
  const response = jsonOk({
    redirectTo: result.mustChangePassword
      ? '/staff/change-password'
      : safeNext(input.next, '/admin'),
  });
  setSessionCookie(
    response.cookies,
    SessionScope.STAFF,
    result.session.token,
    result.session.expiresAt,
  );
  return response;
});
