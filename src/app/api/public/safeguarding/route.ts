import { jsonCreated } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { submitConcern } from '@/server/safeguarding-service';

/** A confidential safeguarding concern. Returns only the reference number. */
export const POST = withApi(async ({ request, client }) =>
  jsonCreated(await submitConcern(await readJsonBody(request), client)),
);
