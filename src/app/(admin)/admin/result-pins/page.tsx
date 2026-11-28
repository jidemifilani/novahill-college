import type { Metadata } from 'next';
import Link from 'next/link';
import { KeyRound, Search } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/form';
import { Badge, Card, Stat } from '@/components/ui/surface';
import { Pagination, Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatNaira } from '@/lib/money';
import { formatDateTime } from '@/lib/utils';
import { listTerms, termLabel } from '@/server/academic-service';
import { getResultPinSettings, listResultPins } from '@/server/result-pin-service';

import { FeesPaidPinsButton, IssuePinForm, PinSettingsForm, RevokePinButton } from './pin-forms';

const SOURCE_BADGE = {
  PURCHASED: { tone: 'accent', label: 'Bought online' },
  ISSUED: { tone: 'neutral', label: 'Issued' },
  FEES_PAID: { tone: 'success', label: 'Free, fees paid' },
} as const;

export const metadata: Metadata = { title: 'Result PINs' };

export default async function ResultPinsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const user = await requireStaffPermission('result_pin.manage');
  const query = await searchParams;
  const q = typeof query.q === 'string' ? query.q.slice(0, 60) : '';
  const page = Number.parseInt(query.page ?? '1', 10) || 1;
  const [settings, terms, list] = await Promise.all([
    getResultPinSettings(),
    listTerms(),
    listResultPins(actorFromUser(user), { q, page }),
  ]);
  const totalPages = Math.max(1, Math.ceil(list.total / list.pageSize));
  const hrefFor = (next: number) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (next > 1) params.set('page', String(next));
    const text = params.toString();
    return text ? `/admin/result-pins?${text}` : '/admin/result-pins';
  };

  return (
    <>
      <AdminPageHeader
        title="Result PINs"
        description={
          <>
            Parents pay for a PIN online on the{' '}
            <Link
              href="/results/buy"
              className="text-accent-text underline underline-offset-2 hover:decoration-2"
            >
              result checker
            </Link>{' '}
            or in the parent portal; the PIN arrives on the receipt and by email. Issue PINs here
            for cash payments, scholarships and replacements.
          </>
        }
      />
      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <h2 className="text-fg text-lg font-semibold">Settings</h2>
          <PinSettingsForm initial={settings} />
        </Card>
        <Card className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-fg text-lg font-semibold">Issue a PIN</h2>
            <p className="text-muted text-sm">
              For a family that paid at the bursary. It opens the term in the portals at once.
            </p>
          </div>
          <IssuePinForm terms={terms.map((term) => ({ id: term.id, label: termLabel(term) }))} />
        </Card>
      </div>

      {settings.freeWithFullFees ? (
        <Card className="mb-6 flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-fg text-lg font-semibold">Free PINs for fees paid in full</h2>
            <p className="text-muted text-sm">
              New full payments get their PIN automatically. For families who paid in full before
              this was switched on, send their PINs here; anyone who already has a PIN for the term
              is skipped.
            </p>
          </div>
          <FeesPaidPinsButton
            terms={terms.map((term) => ({ id: term.id, label: termLabel(term) }))}
          />
        </Card>
      ) : null}

      <Card className="mb-4 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="PINs sold online" value={String(list.soldCount)} />
        <Stat label="Taken online" value={formatNaira(list.soldKobo)} />
        <Stat label="PINs on record" value={String(list.total)} />
      </Card>

      <form role="search" action="/admin/result-pins" className="mb-3 flex max-w-xl gap-2">
        <label htmlFor="pins-q" className="sr-only">
          Search PINs
        </label>
        <Input
          id="pins-q"
          name="q"
          defaultValue={q}
          placeholder="Serial, admission number or name"
        />
        <Button type="submit" variant="secondary">
          <Search aria-hidden size={16} strokeWidth={1.75} /> Search
        </Button>
      </form>

      {list.items.length === 0 ? (
        <Card>
          <EmptyState icon={KeyRound} title={q ? 'No PINs match that search' : 'No PINs yet'}>
            {q
              ? 'Try the serial number from the receipt, or the admission number.'
              : 'PINs appear here when a parent buys one online or you issue one above.'}
          </EmptyState>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          <Table caption="Result PINs, newest first">
            <thead>
              <tr>
                <Th>Serial</Th>
                <Th>Student</Th>
                <Th>Term</Th>
                <Th>How</Th>
                <Th>Used</Th>
                <Th>Created</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {list.items.map((row) => (
                <Tr key={row.id}>
                  <Td className="font-mono text-sm whitespace-nowrap">{row.serial}</Td>
                  <Td>
                    <span className="text-fg">{row.student}</span>
                    <span className="text-muted block text-xs tabular-nums">
                      {row.admissionNumber}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap">{row.term}</Td>
                  <Td>
                    <Badge tone={SOURCE_BADGE[row.source].tone}>
                      {SOURCE_BADGE[row.source].label}
                      {row.receipt ? `, ${row.receipt}` : ''}
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">
                    {row.revoked ? <Badge tone="danger">Cancelled</Badge> : row.uses}
                  </Td>
                  <Td className="text-muted whitespace-nowrap tabular-nums">
                    {formatDateTime(row.createdAt)}
                  </Td>
                  <Td>
                    {row.revoked ? null : <RevokePinButton id={row.id} serial={row.serial} />}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
          <Pagination
            page={list.page}
            totalPages={totalPages}
            hrefFor={hrefFor}
            total={list.total}
            noun="PINs"
          />
        </div>
      )}
    </>
  );
}
