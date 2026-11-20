import { NotFoundError } from '@/lib/api/errors';
import { withStaffApi } from '@/lib/api/handler';
import { toCsv } from '@/lib/csv';
import { isUuid } from '@/lib/ids';
import { formatNaira } from '@/lib/money';
import { formatDate } from '@/lib/utils';
import { listInvoices } from '@/server/billing-service';

/** The term's invoices and balances as CSV, for the bursary spreadsheet. */
export const GET = withStaffApi(['invoice.read'], async ({ actor, searchParams }) => {
  const termId = searchParams.get('termId') ?? '';
  if (!isUuid(termId)) throw new NotFoundError('Term');
  const classId = searchParams.get('classId');
  const rows = await listInvoices(actor, {
    termId,
    classId: classId && isUuid(classId) ? classId : null,
    status: searchParams.get('status'),
  });
  const csv = toCsv(
    [
      'Invoice',
      'Admission number',
      'Student',
      'Class',
      'Total',
      'Paid',
      'Balance',
      'Status',
      'Due',
    ],
    rows.map((row) => [
      row.number,
      row.student.admissionNumber,
      `${row.student.lastName}, ${row.student.firstName}`,
      row.student.class?.name ?? '',
      formatNaira(row.totalKobo),
      formatNaira(row.paidKobo),
      formatNaira(row.balanceKobo),
      row.status,
      formatDate(row.dueDate),
    ]),
  );
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="invoices.csv"',
      'Cache-Control': 'no-store',
    },
  });
});
