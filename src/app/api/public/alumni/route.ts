import { jsonCreated } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { registerAlumni } from '@/server/alumni-service';

/** Alumni sign-up. The same reply whether or not the address was already registered. */
export const POST = withApi(async ({ request, client }) => {
  await registerAlumni(await readJsonBody(request), client);
  return jsonCreated({ received: true });
});
