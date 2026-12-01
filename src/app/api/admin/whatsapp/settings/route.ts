import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { saveWhatsAppSettings } from '@/server/whatsapp/config';

/** Saves the WhatsApp settings. Needs the admin's password; see the service. */
export const PUT = withStaffApi(['whatsapp.configure'], async ({ request, actor }) => {
  await saveWhatsAppSettings(actor, await readJsonBody(request));
  return jsonOk({ saved: true });
});
