import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { getCurrentStudent } from '@/lib/auth/current-user';
import { clearSessionCookie, readSessionToken } from '@/lib/auth/session';
import { SessionScope } from '@/generated/prisma/enums';
import { signOut } from '@/server/auth-service';

export const POST = withApi(async ({ client }) => {
  const [token, student] = await Promise.all([
    readSessionToken(SessionScope.STUDENT),
    getCurrentStudent(),
  ]);
  await signOut(
    token,
    student
      ? { userId: null, label: student.admissionNumber, type: 'STUDENT', entityId: student.id }
      : null,
    client,
  );
  const response = jsonOk({ redirectTo: '/portal/login' });
  clearSessionCookie(response.cookies, SessionScope.STUDENT);
  return response;
});
