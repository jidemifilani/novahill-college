import { after } from 'next/server';

import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { logger } from '@/lib/logger';
import { readJsonBody } from '@/lib/request';
import { notifyAbsences, saveRegister } from '@/server/attendance-service';

/** Saves a register. Families of today's absentees hear once the response has gone. */
export const PUT = withStaffApi('authenticated', async ({ request, actor }) => {
  const body = (await readJsonBody(request)) as { classId?: string; date?: string };
  const result = await saveRegister(actor, body);
  if (result.isToday && result.ABSENT > 0 && body.classId && body.date) {
    const { classId, date } = body;
    after(async () => {
      try {
        await notifyAbsences(classId, date);
      } catch (error) {
        logger.error('Absence alerts failed', { classId, error });
      }
    });
  }
  return jsonOk(result);
});
