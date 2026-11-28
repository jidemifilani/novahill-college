import { jsonCreated } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { subscribe } from '@/server/newsletter-service';

/** Newsletter sign-up: sends a confirmation email (double opt-in). */
export const POST = withApi(async ({ request, client }) =>
  jsonCreated(await subscribe(await readJsonBody(request), client)),
);
