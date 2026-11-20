import { z } from 'zod';

import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { setMfaChallengeCookie } from '@/lib/auth/mfa-cookie';
import { setSessionCookie } from '@/lib/auth/session';
import { safeNext } from '@/lib/safe-next';
import { staffLoginSchema } from '@/lib/validation/auth';
import { SessionScope } from '@/generated/prisma/enums';
import { authenticateStaff } from '@/server/auth-service';

const bodySchema = staffLoginSchema.extend({ next: z.string().max(500).optional() });

export const POST = withApi(async ({ request, client }) => {
  const input = await parseBody(request, bodySchema);
  const next = safeNext(input.next, '/admin');
  const result = await authenticateStaff({ ...input, next }, client);

  if (result.kind === 'mfa') {
    // Password accepted; the session waits for the authenticator code.
    const response = jsonOk({ redirectTo: '/staff/verify', mfaRequired: true });
    setMfaChallengeCookie(response.cookies, result.challenge.token, result.challenge.expiresAt);
    return response;
  }

  const response = jsonOk({
    redirectTo: result.mustChangePassword ? '/staff/change-password' : next,
  });
  setSessionCookie(
    response.cookies,
    SessionScope.STAFF,
    result.session.token,
    result.session.expiresAt,
  );
  return response;
});
