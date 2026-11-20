import { withStaffApi } from '@/lib/api/handler';
import { csvResponse, toCsv } from '@/lib/csv';
import { APPLICATION_STATUS_LABEL, CLASS_LEVEL_LABEL, STREAM_LABEL } from '@/lib/labels';
import { exportApplications } from '@/server/application-service';

export const GET = withStaffApi(['application.export'], async ({ actor }) => {
  const rows = await exportApplications(actor);
  const csv = toCsv(
    [
      'Reference',
      'Status',
      'Class',
      'Stream',
      'Surname',
      'First name',
      'Date of birth',
      'Previous school',
      'Guardian',
      'Relationship',
      'Phone',
      'Email',
      'Submitted',
    ],
    rows.map((row) => [
      row.reference,
      APPLICATION_STATUS_LABEL[row.status],
      CLASS_LEVEL_LABEL[row.entryLevel],
      STREAM_LABEL[row.preferredStream],
      row.lastName,
      row.firstName,
      row.dateOfBirth.toISOString().slice(0, 10),
      row.previousSchool,
      row.guardianName,
      row.guardianRelationship,
      row.guardianPhone,
      row.guardianEmail,
      row.createdAt.toISOString(),
    ]),
  );
  return csvResponse(`applications-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
