import { idParam } from '@/lib/api/params';
import { jsonCreated } from '@/lib/api/responses';
import { withParentApi } from '@/lib/api/handler';
import { PayloadTooLargeError } from '@/lib/request';
import { addPickupByParent } from '@/server/pickup-service';

/** A parent adds someone who may collect their child (id = the child). */
export const POST = withParentApi<{ id: string }>(async ({ request, params, guardian }) => {
  if (Number(request.headers.get('content-length') ?? 0) > 9 * 1024 * 1024) {
    throw new PayloadTooLargeError(8 * 1024 * 1024);
  }
  const contact = await addPickupByParent(
    guardian,
    idParam(params, 'Student'),
    await request.formData(),
  );
  return jsonCreated({ id: contact.id });
});
