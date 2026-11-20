import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AdminPageHeader } from '@/components/admin/page-header';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { TERM_LABEL } from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { can } from '@/lib/rbac/guard';
import { formatDate, formatDateTime } from '@/lib/utils';
import { METHOD_LABEL, getInvoice } from '@/server/billing-service';

import { RecordPaymentForm, VoidInvoiceForm } from '../../billing-forms';

export const metadata: Metadata = { title: 'Invoice' };

const PAYMENT_TONE = { SUCCESS: 'success', PENDING: 'neutral', FAILED: 'danger' } as const;

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('invoice.read');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let invoice;
  try {
    invoice = await getInvoice(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const balance = Math.max(0, invoice.totalKobo - invoice.paidKobo);
  const settled = invoice.payments.some((payment) => payment.status === 'SUCCESS');
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <AdminPageHeader
        back={{ href: `/admin/billing?termId=${invoice.termId}`, label: 'Billing' }}
        title={`Invoice ${invoice.number}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Link
              href={`/admin/students/${invoice.student.id}`}
              className="text-accent-text underline-offset-2 hover:underline"
            >
              {invoice.student.firstName} {invoice.student.lastName}
            </Link>
            · {invoice.student.class?.name ?? 'No class'} · {TERM_LABEL[invoice.term.name]},{' '}
            {invoice.term.session.name}
            {invoice.status === 'VOID' ? <Badge tone="neutral">Cancelled</Badge> : null}
          </span>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <h2 className="text-fg text-lg font-semibold">Items</h2>
            <table className="w-full text-sm">
              <caption className="sr-only">Items on this invoice</caption>
              <tbody>
                {invoice.lines.map((line) => (
                  <tr key={line.id} className="border-line border-b">
                    <td className="text-fg py-2">{line.label}</td>
                    <td className="text-fg py-2 text-right tabular-nums">
                      {formatNaira(line.amountKobo)}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td className="text-fg py-2 font-semibold">Total</td>
                  <td className="text-fg py-2 text-right font-semibold tabular-nums">
                    {formatNaira(invoice.totalKobo)}
                  </td>
                </tr>
                <tr>
                  <td className="text-muted py-1">Received</td>
                  <td className="text-muted py-1 text-right tabular-nums">
                    {formatNaira(invoice.paidKobo)}
                  </td>
                </tr>
                <tr>
                  <td className="text-fg py-1 font-semibold">Balance</td>
                  <td className="text-fg py-1 text-right font-semibold tabular-nums">
                    {formatNaira(balance)}
                  </td>
                </tr>
              </tbody>
            </table>
            <p className="text-subtle text-xs">Due {formatDate(invoice.dueDate)}</p>
            {invoice.voidReason ? (
              <p className="text-muted text-sm">Cancelled: {invoice.voidReason}</p>
            ) : null}
          </Card>
          {invoice.payments.length > 0 ? (
            <Table caption="Payments against this invoice">
              <thead>
                <tr>
                  <Th>When</Th>
                  <Th>Amount</Th>
                  <Th>Method</Th>
                  <Th>Result</Th>
                  <Th>Receipt</Th>
                </tr>
              </thead>
              <tbody>
                {invoice.payments.map((payment) => (
                  <Tr key={payment.id}>
                    <Td className="text-muted whitespace-nowrap">
                      {formatDateTime(payment.paidAt ?? payment.createdAt)}
                    </Td>
                    <Td className="tabular-nums">{formatNaira(payment.amountKobo)}</Td>
                    <Td>
                      {METHOD_LABEL[payment.method]}
                      {payment.providerReference ? (
                        <span className="text-subtle block text-xs">
                          {payment.providerReference}
                        </span>
                      ) : null}
                    </Td>
                    <Td>
                      <Badge tone={PAYMENT_TONE[payment.status]}>
                        {payment.status.toLowerCase()}
                      </Badge>
                    </Td>
                    <Td>
                      {payment.receiptNumber ? (
                        <Link
                          href={`/admin/billing/receipts/${payment.receiptNumber}`}
                          className="text-accent-text tabular-nums underline-offset-2 hover:underline"
                        >
                          {payment.receiptNumber}
                        </Link>
                      ) : null}
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          ) : null}
        </div>
        <div className="flex flex-col gap-4">
          {can(user, 'payment.record') && invoice.status !== 'VOID' && balance > 0 ? (
            <Card className="flex flex-col gap-3">
              <h2 className="text-fg text-lg font-semibold">Record a payment</h2>
              <p className="text-muted text-sm">
                For bank transfers, cash and POS. Online payments record themselves.
              </p>
              <RecordPaymentForm
                invoiceId={invoice.id}
                balanceNaira={balance / 100}
                today={today}
              />
            </Card>
          ) : null}
          {can(user, 'invoice.issue') && invoice.status !== 'VOID' && !settled ? (
            <Card className="flex flex-col gap-3">
              <h2 className="text-fg text-lg font-semibold">Cancel the invoice</h2>
              <p className="text-muted text-sm">
                Only possible while nothing has been paid against it.
              </p>
              <VoidInvoiceForm invoiceId={invoice.id} />
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
