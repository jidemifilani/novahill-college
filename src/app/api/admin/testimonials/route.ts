import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveTestimonial } from '@/server/showcase-service';

export const POST = withStaffApi(['testimonial.manage'], async ({ request, actor }) => {
  const row = await saveTestimonial(actor, null, await readJsonBody(request));
  return jsonCreated({ id: row.id });
});
