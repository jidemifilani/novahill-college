import { withStaffApi } from '@/lib/api/handler';
import { csvResponse, toCsv } from '@/lib/csv';
import { exportStudents } from '@/server/student-service';

export const GET = withStaffApi(['student.export'], async ({ actor }) => {
  const rows = await exportStudents(actor);
  const csv = toCsv(
    [
      'Admission number',
      'Surname',
      'First name',
      'Middle name',
      'Sex',
      'Date of birth',
      'Class',
      'House',
      'Status',
      'Guardian',
      'Guardian phone',
      'Guardian email',
    ],
    rows.map((row) => [
      row.admissionNumber,
      row.lastName,
      row.firstName,
      row.middleName,
      row.gender === 'FEMALE' ? 'Female' : 'Male',
      row.dateOfBirth.toISOString().slice(0, 10),
      row.class?.name ?? '',
      row.house,
      row.status,
      row.guardianName,
      row.guardianPhone,
      row.guardianEmail,
    ]),
  );
  return csvResponse(`students-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
