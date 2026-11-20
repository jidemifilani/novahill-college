import { idParam } from '@/lib/api/params';
import { jsonCreated } from '@/lib/api/responses';
import { parseBody, withStaffApi } from '@/lib/api/handler';
import { enrollSchema } from '@/lib/validation/admin';
import { enrollApplicant } from '@/server/application-service';

/** The temporary password is returned once, shown once and never stored in clear. */
export const POST = withStaffApi<{ id: string }>(
  ['application.enroll', 'student.create'],
  async ({ request, params, actor }) => {
    const { classId } = await parseBody(request, enrollSchema);
    return jsonCreated(await enrollApplicant(actor, idParam(params, 'Application'), classId));
  },
);
