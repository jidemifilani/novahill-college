import { withStaffApi } from '@/lib/api/handler';
import { csvResponse, toCsv } from '@/lib/csv';
import { ALUMNI_OFFER_LABEL } from '@/lib/labels';
import { exportAlumni } from '@/server/alumni-service';

/** Approved alumni who agreed to be contacted. */
export const GET = withStaffApi(['alumni.manage'], async ({ actor }) => {
  const rows = await exportAlumni(actor);
  const csv = toCsv(
    [
      'Surname',
      'First name',
      'Class of',
      'Last class',
      'Email',
      'Phone',
      'Occupation',
      'City',
      'Can help with',
    ],
    rows.map((row) => [
      row.lastName,
      row.firstName,
      row.graduationYear,
      row.lastClass,
      row.email,
      row.phone,
      row.occupation,
      row.city,
      row.offers
        .map((offer) => ALUMNI_OFFER_LABEL[offer as keyof typeof ALUMNI_OFFER_LABEL] ?? offer)
        .join('; '),
    ]),
  );
  return csvResponse(`alumni-${new Date().toISOString().slice(0, 10)}.csv`, csv);
});
