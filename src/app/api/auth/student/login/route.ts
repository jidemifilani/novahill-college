import { z } from 'zod';

import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { setSessionCookie } from '@/lib/auth/session';
import { safeNext } from '@/lib/safe-next';
import { studentLoginSchema } from '@/lib/validation/auth';
import { SessionScope } from '@/generated/prisma/enums';
import { authenticateStudent } from '@/server/auth-service';

const bodySchema = studentLoginSchema.extend({ next: z.string().max(500).optional() });

export const POST = withApi(async ({ request, client }) => {
  const input = await parseBody(request, bodySchema);
  const result = await authenticateStudent(input, client);
  const response = jsonOk({
    redirectTo: result.mustChangePassword
      ? '/portal/account?first=1'
      : safeNext(input.next, '/portal'),
  });
  setSessionCookie(
    response.cookies,
    SessionScope.STUDENT,
    result.session.token,
    result.session.expiresAt,
  );
  return response;
});
