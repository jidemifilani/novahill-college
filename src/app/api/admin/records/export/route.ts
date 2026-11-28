import { withStaffApi } from '@/lib/api/handler';
import { csvResponse, toCsv } from '@/lib/csv';
import { isUuid } from '@/lib/ids';
import { RECORD_SHOW_VALUES, exportRecords, type RecordShow } from '@/server/records-service';

/** The records archive as CSV, with the same filters as the page. */
export const GET = withStaffApi(['student.export'], async ({ actor, searchParams }) => {
  const sessionId = searchParams.get('session') ?? undefined;
  const show = searchParams.get('show') ?? 'all';
  const rows = await exportRecords(actor, {
    q: searchParams.get('q')?.slice(0, 120) || undefined,
    sessionId: isUuid(sessionId) ? sessionId : undefined,
    classLabel: isUuid(sessionId)
      ? searchParams.get('class')?.slice(0, 64) || undefined
      : undefined,
    show: (RECORD_SHOW_VALUES as readonly string[]).includes(show) ? (show as RecordShow) : 'all',
  });
  const csv = toCsv(
    [
      'Admission number',
      'Surname',
      'First name',
      'Middle name',
      'Sex',
      'Date of birth',
      'Status',
      'Archived',
      'Class now',
      'Classes by session',
      'House',
      'State of origin',
      'LGA',
      'Religion',
      'Blood group',
      'Genotype',
      'Previous school',
      'Guardian',
      'Guardian phone',
      'Guardian email',
      'Address',
      'Enrolled',
      'Left',
      'Leaving note',
    ],
    rows.map((row) => [
      row.admissionNumber,
      row.lastName,
      row.firstName,
      row.middleName,
      row.gender === 'FEMALE' ? 'Female' : 'Male',
      row.dateOfBirth.toISOString().slice(0, 10),
      row.status,
      row.deletedAt ? row.deletedAt.toISOString().slice(0, 10) : '',
      row.class?.name ?? '',
      row.classHistory.map((entry) => `${entry.session.name}: ${entry.classLabel}`).join('; '),
      row.house,
      row.stateOfOrigin,
      row.lga,
      row.religion,
      row.bloodGroup,
      row.genotype,
      row.previousSchool,
      row.guardianName,
      row.guardianPhone,
      row.guardianEmail,
      row.address,
      row.enrolledOn.toISOString().slice(0, 10),
      row.leftOn ? row.leftOn.toISOString().slice(0, 10) : '',
      row.leavingNote,
    ]),
  );
  return csvResponse(`student-records-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
