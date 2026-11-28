import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { sendTestIssue } from '@/server/newsletter-service';

/** Sends the newsletter to the signed-in staff member only. */
export const POST = withStaffApi<{ id: string }>(['newsletter.manage'], async ({ params, actor }) =>
  jsonOk(await sendTestIssue(actor, idParam(params, 'Newsletter'))),
);
