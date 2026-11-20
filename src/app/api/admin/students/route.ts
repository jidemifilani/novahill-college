import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createStudent } from '@/server/student-service';

export const POST = withStaffApi(['student.create'], async ({ request, actor }) => {
  const created = await createStudent(actor, await readJsonBody(request));
  return jsonCreated({ id: created.id });
});
