import { Crest } from '@/components/site/crest';
import { Card } from '@/components/ui/surface';
import { formatNaira } from '@/lib/money';
import { formatDateTime } from '@/lib/utils';

export type ReceiptData = {
  receiptNumber: string;
  amountKobo: number;
  paidAt: Date | null;
  purpose: string;
  method: string;
  payer: string;
  details: { label: string; value: string }[];
  balanceAfterKobo?: number | null;
};

/** A printable receipt. The same layout for staff, parents and applicants. */
export const ReceiptView = ({
  receipt,
  school,
}: {
  receipt: ReceiptData;
  school: { schoolName: string; address: string; phone: string; email: string };
}) => (
  <Card className="print-card flex flex-col gap-6">
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-center gap-3">
        <Crest size={44} />
        <div className="flex flex-col">
          <span className="text-fg text-lg font-bold">{school.schoolName}</span>
          <span className="text-muted text-sm">{school.address}</span>
          <span className="text-muted text-sm">
            {school.phone} · {school.email}
          </span>
        </div>
      </div>
      <div className="text-right">
        <p className="text-subtle text-xs font-semibold tracking-[0.16em] uppercase">Receipt</p>
        <p className="text-fg text-xl font-bold tabular-nums">{receipt.receiptNumber}</p>
      </div>
    </header>
    <div className="border-line flex flex-wrap items-end justify-between gap-4 border-y py-5">
      <div>
        <p className="text-muted text-sm">Amount received</p>
        <p className="text-fg text-3xl font-bold tabular-nums">{formatNaira(receipt.amountKobo)}</p>
      </div>
      <p className="text-muted text-sm">{receipt.paidAt ? formatDateTime(receipt.paidAt) : ''}</p>
    </div>
    <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
      <div>
        <dt className="text-subtle">For</dt>
        <dd className="text-fg font-medium">{receipt.purpose}</dd>
      </div>
      <div>
        <dt className="text-subtle">Paid by</dt>
        <dd className="text-fg font-medium">{receipt.payer}</dd>
      </div>
      <div>
        <dt className="text-subtle">Method</dt>
        <dd className="text-fg font-medium">{receipt.method}</dd>
      </div>
      {receipt.details.map((detail) => (
        <div key={detail.label}>
          <dt className="text-subtle">{detail.label}</dt>
          <dd className="text-fg font-medium">{detail.value}</dd>
        </div>
      ))}
      {receipt.balanceAfterKobo !== undefined && receipt.balanceAfterKobo !== null ? (
        <div>
          <dt className="text-subtle">Balance on the invoice now</dt>
          <dd className="text-fg font-medium tabular-nums">
            {formatNaira(receipt.balanceAfterKobo)}
          </dd>
        </div>
      ) : null}
    </dl>
    <p className="text-subtle text-xs">
      This receipt was produced by the school&apos;s system and is valid without a signature. Quote
      the receipt number in any query.
    </p>
  </Card>
);
