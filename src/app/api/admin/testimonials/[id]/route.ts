import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { deleteTestimonial, saveTestimonial } from '@/server/showcase-service';

export const PATCH = withStaffApi<{ id: string }>(['testimonial.manage'], async ({ request, params, actor }) => {
  const row = await saveTestimonial(actor, idParam(params, 'Testimonial'), await readJsonBody(request));
  return jsonOk({ id: row.id });
});

export const DELETE = withStaffApi<{ id: string }>(['testimonial.manage'], async ({ params, actor }) => {
  await deleteTestimonial(actor, idParam(params, 'Testimonial'));
  return jsonOk({ deleted: true });
});
