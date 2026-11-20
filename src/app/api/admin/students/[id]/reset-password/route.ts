import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { resetStudentPassword } from '@/server/student-service';

export const POST = withStaffApi<{ id: string }>(
  ['student.reset_password'],
  async ({ params, actor }) => {
    const result = await resetStudentPassword(actor, idParam(params, 'Student'));
    return jsonOk(result ?? { done: true });
  },
);
