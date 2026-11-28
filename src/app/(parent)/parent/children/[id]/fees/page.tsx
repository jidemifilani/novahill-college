import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, Receipt, Wallet } from 'lucide-react';

import { PayButton } from '@/components/billing/pay-button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Eyebrow } from '@/components/ui/surface';
import { requireParentOfPage } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { TERM_LABEL } from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { formatDate } from '@/lib/utils';
import { METHOD_LABEL, listInvoicesForParent } from '@/server/billing-service';
import { getOperations } from '@/server/operations-service';
import { listChildrenForParent } from '@/server/parent-service';
import { checkoutOptions } from '@/server/payment-service';

export const metadata: Metadata = { title: 'Fees' };

const STATUS = {
  UNPAID: { label: 'Unpaid', tone: 'warning' },
  PART_PAID: { label: 'Part paid', tone: 'accent' },
  PAID: { label: 'Paid', tone: 'success' },
  VOID: { label: 'Cancelled', tone: 'neutral' },
} as const;

/** A child's invoices, online payment and receipts (recommendations 21, 23 and 24). */
export default async function ChildFeesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const guardian = await requireParentOfPage(id);
  const [children, invoices, ops, providers] = await Promise.all([
    listChildrenForParent(guardian),
    listInvoicesForParent(guardian, id),
    getOperations(),
    checkoutOptions(),
  ]);
  const child = children.find((entry) => entry.id === id);
  if (!child) notFound();
  const online = providers.length > 0;
  const outstanding = invoices.reduce(
    (sum, invoice) => sum + Math.max(0, invoice.totalKobo - invoice.paidKobo),
    0,
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-3">
        <Link
          href={`/parent/children/${id}`}
          transitionTypes={['nav-back']}
          className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-medium"
        >
          <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> {child.firstName}
        </Link>
        <Eyebrow>Fees</Eyebrow>
        <h1 className="text-headline text-fg">
          {outstanding > 0 ? `${formatNaira(outstanding)} outstanding` : 'Nothing outstanding'}
        </h1>
        <p className="text-muted">
          {child.firstName} {child.lastName} · {child.class?.name ?? 'No class yet'}
        </p>
      </div>

      {ops.bankName && ops.bankAccountNumber ? (
        <Card className="text-muted text-sm">
          Prefer a bank transfer? Pay to {ops.bankName}, {ops.bankAccountName}, account number{' '}
          <span className="text-fg font-semibold tabular-nums">{ops.bankAccountNumber}</span>, and
          use the invoice number as the reference. The bursary records it within two working days.
        </Card>
      ) : null}

      {invoices.length === 0 ? (
        <Card>
          <EmptyState icon={Wallet} title="No invoices yet">
            The school issues invoices at the start of each term. They will appear here, and you
            will get a message.
          </EmptyState>
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {invoices.map((invoice) => {
            const balance = Math.max(0, invoice.totalKobo - invoice.paidKobo);
            const status = STATUS[invoice.status];
            return (
              <li key={invoice.id}>
                <Card
                  as="section"
                  aria-labelledby={`invoice-${invoice.id}`}
                  className="flex flex-col gap-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex flex-col gap-1">
                      <h2 id={`invoice-${invoice.id}`} className="text-fg text-lg font-semibold">
                        {TERM_LABEL[invoice.term.name]}, {invoice.term.session.name}
                      </h2>
                      <p className="text-muted text-sm">
                        Invoice {invoice.number} · due {formatDate(invoice.dueDate)}
                      </p>
                    </div>
                    <Badge tone={status.tone}>{status.label}</Badge>
                  </div>
                  <table className="w-full text-sm">
                    <caption className="sr-only">Items on invoice {invoice.number}</caption>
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
                        <td className="text-muted py-1">Paid</td>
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
                  {balance > 0 && online ? (
                    <div>
                      <PayButton
                        endpoint="/api/parent/payments"
                        body={{ invoiceId: invoice.id }}
                        providers={providers}
                      >
                        Pay {formatNaira(balance)} online
                      </PayButton>
                      <p className="text-subtle mt-2 text-xs">
                        Card, bank transfer or USSD through{' '}
                        {providers.map((provider) => provider.label).join(' or ')}.
                      </p>
                    </div>
                  ) : null}
                  {invoice.payments.some((payment) => payment.status === 'SUCCESS') ? (
                    <div className="flex flex-col gap-1">
                      <h3 className="text-fg text-sm font-semibold">Payments</h3>
                      <ul className="flex flex-col">
                        {invoice.payments
                          .filter(
                            (payment) => payment.status === 'SUCCESS' && payment.receiptNumber,
                          )
                          .map((payment) => (
                            <li key={payment.id}>
                              <Link
                                href={`/parent/receipts/${payment.receiptNumber}`}
                                className="text-accent-text inline-flex min-h-11 items-center gap-2 text-sm underline-offset-2 hover:underline"
                              >
                                <Receipt aria-hidden size={16} strokeWidth={1.75} />
                                {formatNaira(payment.amountKobo)} on {formatDate(payment.paidAt)} ·{' '}
                                {METHOD_LABEL[payment.method]} · {payment.receiptNumber}
                              </Link>
                            </li>
                          ))}
                      </ul>
                    </div>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
