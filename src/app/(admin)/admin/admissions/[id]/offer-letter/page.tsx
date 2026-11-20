import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { OfferLetter } from '@/components/admissions/offer-letter';
import { AdminPageHeader } from '@/components/admin/page-header';
import { PrintButton } from '@/components/results/print-button';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { getOfferLetter } from '@/server/applicant-service';

export const metadata: Metadata = { title: 'Offer letter' };

/** The same letter the family sees, for printing and signing at the office. */
export default async function StaffOfferLetterPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireStaffPermission('application.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const letter = await getOfferLetter(id);
  if (!letter) notFound();
  return (
    <>
      <div className="no-print">
        <AdminPageHeader
          back={{ href: `/admin/admissions/${id}`, label: 'Application' }}
          title="Offer letter"
          actions={<PrintButton />}
        />
      </div>
      <div className="print-area max-w-3xl">
        <OfferLetter letter={letter} />
      </div>
    </>
  );
}
