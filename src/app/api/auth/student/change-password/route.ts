import { jsonOk } from '@/lib/api/responses';
import { parseBody, withStudentApi } from '@/lib/api/handler';
import { changePasswordSchema } from '@/lib/validation/auth';
import { changeStudentPassword } from '@/server/auth-service';

export const POST = withStudentApi(async ({ request, client, student }) => {
  const input = await parseBody(request, changePasswordSchema);
  await changeStudentPassword(student.id, student.sessionId, input, client);
  return jsonOk({ changed: true });
});
