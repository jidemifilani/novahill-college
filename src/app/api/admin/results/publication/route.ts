import { after } from 'next/server';

import { jsonOk } from '@/lib/api/responses';
import { parseWith, withStaffApi } from '@/lib/api/handler';
import { logger } from '@/lib/logger';
import { readJsonBody } from '@/lib/request';
import { publicationSchema } from '@/lib/validation/admin';
import { notifyResultsPublished, setPublication } from '@/server/result-service';

export const POST = withStaffApi(['result.publish'], async ({ request, actor }) => {
  const body = await readJsonBody(request);
  const result = await setPublication(actor, body);
  if (result.newlyPublished) {
    const { classId, termId } = parseWith(publicationSchema, body);
    // Families hear about it once the response has gone back to the screen.
    after(async () => {
      try {
        const sent = await notifyResultsPublished(classId, termId);
        logger.info('Result notifications sent', { classId, termId, sent });
      } catch (error) {
        logger.error('Result notifications failed', { classId, termId, error });
      }
    });
  }
  return jsonOk(result);
});
