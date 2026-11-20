import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { getCurrentUser } from '@/lib/auth/current-user';
import { clearSessionCookie, readSessionToken } from '@/lib/auth/session';
import { SessionScope } from '@/generated/prisma/enums';
import { signOut } from '@/server/auth-service';

export const POST = withApi(async ({ client }) => {
  const [token, user] = await Promise.all([readSessionToken(SessionScope.STAFF), getCurrentUser()]);
  await signOut(
    token,
    user ? { userId: user.id, label: user.email, type: 'USER', entityId: user.id } : null,
    client,
  );
  const response = jsonOk({ redirectTo: '/staff/login' });
  clearSessionCookie(response.cookies, SessionScope.STAFF);
  return response;
});
