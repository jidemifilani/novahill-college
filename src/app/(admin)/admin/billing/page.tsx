import type { Metadata } from 'next';
import Link from 'next/link';
import { Download, Wallet } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card, Stat } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { TERM_LABEL } from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { can } from '@/lib/rbac/guard';
import { cn, formatDate } from '@/lib/utils';
import { getCurrentTerm, listClasses, listTerms } from '@/server/academic-service';
import { billingSummary, listInvoices } from '@/server/billing-service';

import { IssueInvoicesForm } from './billing-forms';

export const metadata: Metadata = { title: 'Billing' };

const STATUS = {
  UNPAID: { label: 'Unpaid', tone: 'warning' },
  PART_PAID: { label: 'Part paid', tone: 'accent' },
  PAID: { label: 'Paid', tone: 'success' },
  VOID: { label: 'Cancelled', tone: 'neutral' },
} as const;

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ termId?: string; classId?: string; status?: string }>;
}) {
  const user = await requireStaffPermission('invoice.read');
  const actor = actorFromUser(user);
  const query = await searchParams;
  const [terms, classes, current] = await Promise.all([
    listTerms(),
    listClasses(),
    getCurrentTerm(),
  ]);
  const termId =
    query.termId && isUuid(query.termId) ? query.termId : (current?.id ?? terms[0]?.id);
  const term = terms.find((entry) => entry.id === termId);
  const classId = query.classId && isUuid(query.classId) ? query.classId : null;

  if (!term) {
    return (
      <>
        <AdminPageHeader title="Billing" />
        <Card>
          <EmptyState icon={Wallet} title="No terms yet">
            Create the academic session and its terms under Classes &amp; subjects first.
          </EmptyState>
        </Card>
      </>
    );
  }

  const [summary, invoices] = await Promise.all([
    billingSummary(actor, term.id),
    listInvoices(actor, { termId: term.id, classId, status: query.status ?? null }),
  ]);
  const termLabel = `${TERM_LABEL[term.name]}, ${term.session.name}`;
  const link = (next: Record<string, string | null>) => {
    const params = new URLSearchParams();
    const merged = { termId: term.id, classId, status: query.status ?? null, ...next };
    for (const [key, value] of Object.entries(merged)) if (value) params.set(key, value);
    return `/admin/billing?${params.toString()}`;
  };
  const defaultDue = new Date(term.startsOn.getTime() + 14 * 86_400_000).toISOString().slice(0, 10);

  return (
    <>
      <AdminPageHeader
        title="Billing"
        description={`Invoices, payments and balances for ${termLabel}.`}
        actions={
          <>
            <a
              href={`/api/admin/billing/export?termId=${term.id}${classId ? `&classId=${classId}` : ''}`}
              className={buttonClasses('secondary', 'sm')}
            >
              <Download aria-hidden size={16} strokeWidth={1.75} /> Export CSV
            </a>
            {can(user, 'invoice.issue') && summary.outstandingKobo > 0 ? (
              <ApiAction
                endpoint="/api/admin/billing/reminders"
                body={{ termId: term.id, classId }}
                success="Reminders sent"
                confirm={{
                  title: 'Send fee reminders?',
                  description: `Every family with a balance for ${termLabel}${classId ? ' in this class' : ''} gets a message by email and WhatsApp or SMS.`,
                  confirmLabel: 'Send reminders',
                  tone: 'primary',
                }}
              >
                Send reminders
              </ApiAction>
            ) : null}
          </>
        }
      />

      <nav aria-label="Choose a term" className="mb-4 flex flex-wrap gap-1">
        {terms.slice(0, 6).map((entry) => (
          <Link
            key={entry.id}
            href={`/admin/billing?termId=${entry.id}`}
            aria-current={entry.id === term.id ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-11 items-center rounded-md px-3 text-sm',
              entry.id === term.id
                ? 'bg-accent-soft text-fg font-semibold'
                : 'text-muted hover:text-fg',
            )}
          >
            {TERM_LABEL[entry.name]} {entry.session.name}
          </Link>
        ))}
      </nav>

      <div className="mb-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card className="grid content-start gap-x-6 gap-y-5 sm:grid-cols-2">
          <Stat label="Billed" value={formatNaira(summary.billedKobo)} />
          <Stat label="Received" value={formatNaira(summary.paidKobo)} />
          <Stat label="Outstanding" value={formatNaira(summary.outstandingKobo)} />
          <Stat
            label="Paid in full"
            value={`${summary.paidInFull}/${summary.invoices}`}
            hint={`${summary.partPaid} part paid`}
          />
        </Card>
        {can(user, 'invoice.issue') ? (
          <Card className="flex flex-col gap-3">
            <h2 className="text-fg font-semibold">Issue invoices</h2>
            <p className="text-muted text-sm">
              Built from the active fee schedule. Students who already have an invoice for this term
              are skipped.
            </p>
            <IssueInvoicesForm
              termId={term.id}
              classes={classes.map((item) => ({ id: item.id, name: item.name }))}
              defaultDue={defaultDue}
            />
          </Card>
        ) : null}
      </div>

      <nav aria-label="Filter invoices" className="mb-3 flex flex-wrap gap-1">
        {(
          [
            [null, 'All'],
            ['UNPAID', 'Unpaid'],
            ['PART_PAID', 'Part paid'],
            ['PAID', 'Paid'],
            ['VOID', 'Cancelled'],
          ] as const
        ).map(([value, label]) => (
          <Link
            key={label}
            href={link({ status: value })}
            aria-current={(query.status ?? null) === value ? 'page' : undefined}
            className={cn(
              'inline-flex min-h-11 items-center rounded-md px-3 text-sm',
              (query.status ?? null) === value
                ? 'bg-accent-soft text-fg font-semibold'
                : 'text-muted hover:text-fg',
            )}
          >
            {label}
          </Link>
        ))}
      </nav>

      {invoices.length === 0 ? (
        <Card>
          <EmptyState icon={Wallet} title="No invoices here">
            Issue the term&apos;s invoices from the panel above. Each family sees theirs in the
            parent portal and can pay online.
          </EmptyState>
        </Card>
      ) : (
        <Table caption={`Invoices for ${termLabel}`}>
          <thead>
            <tr>
              <Th>Invoice</Th>
              <Th>Student</Th>
              <Th>Class</Th>
              <Th className="text-right">Total</Th>
              <Th className="text-right">Balance</Th>
              <Th>Status</Th>
              <Th>Due</Th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <Tr key={invoice.id}>
                <Td>
                  <Link
                    href={`/admin/billing/invoices/${invoice.id}`}
                    className="text-accent-text font-medium tabular-nums underline-offset-2 hover:underline"
                  >
                    {invoice.number}
                  </Link>
                </Td>
                <Td>
                  {invoice.student.lastName}, {invoice.student.firstName}
                  <span className="text-subtle block text-xs tabular-nums">
                    {invoice.student.admissionNumber}
                  </span>
                </Td>
                <Td className="text-muted">{invoice.student.class?.name ?? ''}</Td>
                <Td className="text-right tabular-nums">{formatNaira(invoice.totalKobo)}</Td>
                <Td className="text-right font-semibold tabular-nums">
                  {formatNaira(invoice.balanceKobo)}
                </Td>
                <Td>
                  <Badge tone={STATUS[invoice.status].tone}>{STATUS[invoice.status].label}</Badge>
                </Td>
                <Td className="text-muted whitespace-nowrap">{formatDate(invoice.dueDate)}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
