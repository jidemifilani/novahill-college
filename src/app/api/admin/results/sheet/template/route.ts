import { NotFoundError } from '@/lib/api/errors';
import { withStaffApi } from '@/lib/api/handler';
import { toCsv } from '@/lib/csv';
import { isUuid } from '@/lib/ids';
import { scoreTemplate } from '@/server/import-service';

/** The class list for one subject, ready to fill in offline. */
export const GET = withStaffApi('authenticated', async ({ actor, searchParams }) => {
  const classId = searchParams.get('classId') ?? '';
  const subjectId = searchParams.get('subjectId') ?? '';
  const termId = searchParams.get('termId') ?? '';
  if (!isUuid(classId) || !isUuid(subjectId) || !isUuid(termId))
    throw new NotFoundError('Score sheet');
  const template = await scoreTemplate(actor, { classId, subjectId, termId });
  return new Response(toCsv(template.headers, template.rows), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${template.fileName}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
});
