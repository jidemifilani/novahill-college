import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { sendIssue } from '@/server/newsletter-service';

/** Sending can take a while; the service stops in time and the next press resumes. */
export const maxDuration = 300;

export const POST = withStaffApi<{ id: string }>(['newsletter.manage'], async ({ params, actor }) =>
  jsonOk(await sendIssue(actor, idParam(params, 'Newsletter'))),
);
