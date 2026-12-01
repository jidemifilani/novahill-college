import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { resetSimulation, simulate } from '@/server/whatsapp/chats';

export const maxDuration = 120;

/** One message to the practice chat. Nothing is sent to WhatsApp. */
export const POST = withStaffApi(['whatsapp.reply'], async ({ request, actor }) =>
  jsonOk(await simulate(actor, await readJsonBody(request))),
);

export const DELETE = withStaffApi(['whatsapp.reply'], async ({ actor }) => {
  await resetSimulation(actor);
  return jsonOk({ reset: true });
});
