import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { getCurrentGuardian } from '@/lib/auth/current-user';
import { clearSessionCookie, readSessionToken } from '@/lib/auth/session';
import { SessionScope } from '@/generated/prisma/enums';
import { signOut } from '@/server/auth-service';

export const POST = withApi(async ({ client }) => {
  const [token, guardian] = await Promise.all([
    readSessionToken(SessionScope.PARENT),
    getCurrentGuardian(),
  ]);
  await signOut(
    token,
    guardian
      ? { userId: null, label: guardian.email, type: 'PARENT', entityId: guardian.id }
      : null,
    client,
  );
  const response = jsonOk({ redirectTo: '/parent/login' });
  clearSessionCookie(response.cookies, SessionScope.PARENT);
  return response;
});
