import { idParam } from '@/lib/api/params';
import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { PayloadTooLargeError } from '@/lib/request';
import { addPickupByStaff } from '@/server/pickup-service';

/** Staff add someone to a student's pickup list (id = the student). */
export const POST = withStaffApi<{ id: string }>(
  ['pickup.manage'],
  async ({ request, params, actor }) => {
    if (Number(request.headers.get('content-length') ?? 0) > 9 * 1024 * 1024) {
      throw new PayloadTooLargeError(8 * 1024 * 1024);
    }
    const contact = await addPickupByStaff(
      actor,
      idParam(params, 'Student'),
      await request.formData(),
    );
    return jsonCreated({ id: contact.id });
  },
);
