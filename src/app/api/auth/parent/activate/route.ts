import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { setSessionCookie } from '@/lib/auth/session';
import { readJsonBody } from '@/lib/request';
import { SessionScope } from '@/generated/prisma/enums';
import { completeParentLink } from '@/server/parent-service';

/** Activation and password-reset links both land here and sign the parent in. */
export const POST = withApi(async ({ request, client }) => {
  const session = await completeParentLink(await readJsonBody(request), client);
  const response = jsonOk({ redirectTo: '/parent' });
  setSessionCookie(response.cookies, SessionScope.PARENT, session.token, session.expiresAt);
  return response;
});
