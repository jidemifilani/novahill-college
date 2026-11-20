import { z } from 'zod';

import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { MFA_CHALLENGE_COOKIE, clearMfaChallengeCookie } from '@/lib/auth/mfa-cookie';
import { setSessionCookie } from '@/lib/auth/session';
import { safeNext } from '@/lib/safe-next';
import { SessionScope } from '@/generated/prisma/enums';
import { verifyStaffMfa } from '@/server/auth-service';

const bodySchema = z.object({
  code: z
    .string()
    .trim()
    .min(6, 'Enter the 6-digit code, or a recovery code.')
    .max(20, 'Enter the 6-digit code, or a recovery code.'),
});

/** Second step of staff sign-in: the authenticator or recovery code. */
export const POST = withApi(async ({ request, client }) => {
  const input = await parseBody(request, bodySchema);
  const token = request.cookies.get(MFA_CHALLENGE_COOKIE)?.value ?? null;
  const result = await verifyStaffMfa(token, input, client);
  const response = jsonOk({
    redirectTo: result.mustChangePassword
      ? '/staff/change-password'
      : safeNext(result.nextPath ?? undefined, '/admin'),
  });
  clearMfaChallengeCookie(response.cookies);
  setSessionCookie(
    response.cookies,
    SessionScope.STAFF,
    result.session.token,
    result.session.expiresAt,
  );
  return response;
});
