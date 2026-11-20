import { jsonCreated } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { contactSchema } from '@/lib/validation/public';
import { submitContactMessage } from '@/server/message-service';

export const POST = withApi(async ({ request, client }) => {
  const data = await parseBody(request, contactSchema);
  await submitContactMessage(data, client);
  return jsonCreated({ received: true });
});
