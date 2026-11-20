import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { ReceiptView } from '@/components/billing/receipt-view';
import { PrintButton } from '@/components/results/print-button';
import { requireParentPage } from '@/lib/auth/guards';
import { TERM_LABEL } from '@/lib/labels';
import { METHOD_LABEL, PURPOSE_LABEL, getReceiptByNumber } from '@/server/billing-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Receipt' };

/** A receipt for one of this parent's children. Anything else is "not found". */
export default async function ParentReceiptPage({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  const [{ number }, guardian, school] = await Promise.all([
    params,
    requireParentPage(),
    getSchoolProfile(),
  ]);
  const payment = /^RCT-\d{4}-\d{5}$/.test(number) ? await getReceiptByNumber(number) : null;
  const student = payment?.invoice?.student;
  if (
    !payment ||
    payment.status !== 'SUCCESS' ||
    !student ||
    !guardian.childIds.includes(student.id)
  ) {
    notFound();
  }
  const invoice = payment.invoice!;

  return (
    <div className="flex flex-col gap-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/parent/children/${student.id}/fees`}
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> Fees
        </Link>
        <PrintButton />
      </div>
      <h1 className="sr-only">Receipt {payment.receiptNumber}</h1>
      <div className="print-area">
        <ReceiptView
          school={school}
          receipt={{
            receiptNumber: payment.receiptNumber!,
            amountKobo: payment.amountKobo,
            paidAt: payment.paidAt,
            purpose: PURPOSE_LABEL[payment.purpose],
            method: METHOD_LABEL[payment.method],
            payer: payment.payerName,
            details: [
              {
                label: 'Student',
                value: `${student.firstName} ${student.lastName} (${student.admissionNumber})`,
              },
              { label: 'Invoice', value: invoice.number },
              {
                label: 'Term',
                value: `${TERM_LABEL[invoice.term.name]}, ${invoice.term.session.name}`,
              },
            ],
          }}
        />
      </div>
    </div>
  );
}
