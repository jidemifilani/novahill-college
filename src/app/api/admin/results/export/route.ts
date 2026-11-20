import { withStaffApi } from '@/lib/api/handler';
import { NotFoundError } from '@/lib/api/errors';
import { csvResponse, toCsv } from '@/lib/csv';
import { isUuid } from '@/lib/ids';
import { exportBroadsheet } from '@/server/result-service';

/** Class broadsheet for one term: every student's total per subject, average and position. */
export const GET = withStaffApi(['result.export'], async ({ searchParams, actor }) => {
  const classId = searchParams.get('classId');
  const termId = searchParams.get('termId');
  if (!isUuid(classId) || !isUuid(termId)) throw new NotFoundError('Broadsheet');

  const sheet = await exportBroadsheet(actor, classId, termId);
  const csv = toCsv(
    [
      'Admission number',
      'Name',
      ...sheet.subjects.map((subject) => subject.code),
      'Average',
      'Position',
    ],
    sheet.rows.map((row) => [
      row.admissionNumber,
      row.name,
      ...row.totals,
      row.average,
      row.position,
    ]),
  );
  return csvResponse(`broadsheet-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
