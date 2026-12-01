import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { testConnection } from '@/server/whatsapp/cloud';

/** Asks Meta which number the saved keys belong to. No message is sent. */
export const POST = withStaffApi(['whatsapp.configure'], async ({ actor }) =>
  jsonOk(await testConnection(actor)),
);
