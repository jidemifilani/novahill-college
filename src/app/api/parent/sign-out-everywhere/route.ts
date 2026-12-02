import { jsonOk } from '@/lib/api/responses';
import { withParentApi } from '@/lib/api/handler';
import { clearSessionCookie } from '@/lib/auth/session';
import { SessionScope } from '@/generated/prisma/enums';
import { signOutParentEverywhere } from '@/server/parent-service';

/** For a lost or shared phone: ends every sign-in of this parent, this one included. */
export const POST = withParentApi(async ({ guardian, client }) => {
  await signOutParentEverywhere(guardian, client);
  const response = jsonOk({ redirectTo: '/parent/login' });
  clearSessionCookie(response.cookies, SessionScope.PARENT);
  return response;
});
