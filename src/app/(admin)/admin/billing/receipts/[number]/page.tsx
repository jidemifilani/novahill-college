import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ReceiptView } from '@/components/billing/receipt-view';
import { AdminPageHeader } from '@/components/admin/page-header';
import { PrintButton } from '@/components/results/print-button';
import { requireStaffPermission } from '@/lib/auth/guards';
import { TERM_LABEL } from '@/lib/labels';
import { METHOD_LABEL, PURPOSE_LABEL, getReceiptByNumber } from '@/server/billing-service';
import { getSchoolProfile } from '@/server/settings-service';

export const metadata: Metadata = { title: 'Receipt' };

export default async function StaffReceiptPage({
  params,
}: {
  params: Promise<{ number: string }>;
}) {
  await requireStaffPermission('invoice.read');
  const [{ number }, school] = await Promise.all([params, getSchoolProfile()]);
  const payment = /^RCT-\d{4}-\d{5}$/.test(number) ? await getReceiptByNumber(number) : null;
  if (!payment || payment.status !== 'SUCCESS' || !payment.receiptNumber) notFound();
  const invoice = payment.invoice;
  const details = invoice
    ? [
        {
          label: 'Student',
          value: `${invoice.student.firstName} ${invoice.student.lastName} (${invoice.student.admissionNumber})`,
        },
        { label: 'Invoice', value: invoice.number },
        { label: 'Term', value: `${TERM_LABEL[invoice.term.name]}, ${invoice.term.session.name}` },
      ]
    : payment.application
      ? [
          {
            label: 'Applicant',
            value: `${payment.application.firstName} ${payment.application.lastName}`,
          },
          { label: 'Application', value: payment.application.reference },
        ]
      : payment.student && payment.term
        ? [
            {
              label: 'Student',
              value: `${payment.student.firstName} ${payment.student.lastName} (${payment.student.admissionNumber})`,
            },
            {
              label: 'Term',
              value: `${TERM_LABEL[payment.term.name]}, ${payment.term.session.name}`,
            },
            ...(payment.resultPin
              ? [{ label: 'PIN serial', value: payment.resultPin.serial }]
              : []),
          ]
        : [];

  return (
    <>
      <div className="no-print">
        <AdminPageHeader
          back={
            invoice
              ? {
                  href: `/admin/billing/invoices/${invoice.id}`,
                  label: `Invoice ${invoice.number}`,
                }
              : { href: '/admin/billing', label: 'Billing' }
          }
          title={`Receipt ${payment.receiptNumber}`}
          actions={<PrintButton />}
        />
      </div>
      <div className="print-area max-w-3xl">
        <ReceiptView
          school={school}
          receipt={{
            receiptNumber: payment.receiptNumber,
            amountKobo: payment.amountKobo,
            paidAt: payment.paidAt,
            purpose: PURPOSE_LABEL[payment.purpose],
            method: METHOD_LABEL[payment.method],
            payer: payment.payerName,
            details: [
              ...details,
              ...(payment.providerReference
                ? [{ label: 'Reference', value: payment.providerReference }]
                : []),
            ],
          }}
        />
      </div>
    </>
  );
}
