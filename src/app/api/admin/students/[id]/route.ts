import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateStudent, archiveStudent } from '@/server/student-service';

type Params = { id: string };

export const PATCH = withStaffApi<Params>(
  ['student.update'],
  async ({ request, params, actor }) => {
    const updated = await updateStudent(
      actor,
      idParam(params, 'Student'),
      await readJsonBody(request),
    );
    return jsonOk({ id: updated.id });
  },
);

export const DELETE = withStaffApi<Params>(['student.delete'], async ({ params, actor }) => {
  await archiveStudent(actor, idParam(params, 'Student'));
  return jsonOk({ deleted: true });
});
