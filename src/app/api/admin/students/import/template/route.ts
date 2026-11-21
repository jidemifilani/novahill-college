import { withStaffApi } from '@/lib/api/handler';
import { toCsv } from '@/lib/csv';
import { STUDENT_TEMPLATE_HEADERS } from '@/server/import-service';

/** An empty register with one example row to overwrite. */
export const GET = withStaffApi(
  ['student.create'],
  async () =>
    new Response(
      toCsv(STUDENT_TEMPLATE_HEADERS, [
        [
          'Adaeze',
          '',
          'Okafor',
          'F',
          '14/03/2015',
          'JSS 1 Gold',
          'Amber',
          'Mrs. Ngozi Okafor',
          '0803 123 4567',
          'ngozi@example.com',
          '5 Admiralty Way, Lekki',
        ],
      ]),
      {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="student-import-template.csv"',
          'Cache-Control': 'no-store',
        },
      },
    ),
);
