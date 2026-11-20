import { idParam } from '@/lib/api/params';
import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { addGuardianToStudent } from '@/server/parent-service';

export const POST = withStaffApi<{ id: string }>(
  ['guardian.manage'],
  async ({ request, params, actor }) =>
    jsonCreated(
      await addGuardianToStudent(actor, idParam(params, 'Student'), await readJsonBody(request)),
    ),
);
