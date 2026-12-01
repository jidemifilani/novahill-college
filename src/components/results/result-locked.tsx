import { LockKeyhole } from 'lucide-react';
import Link from 'next/link';

import { PayButton, type PayOption } from '@/components/billing/pay-button';
import { Card } from '@/components/ui/surface';
import { mailDelivers } from '@/lib/mailer';
import { formatNaira } from '@/lib/money';

/**
 * Shown in place of a report card while the school requires a result PIN and
 * none has been bought or issued for this term yet. The PIN, once bought,
 * opens the term in both portals; nobody has to type it here.
 */
export const ResultLocked = ({
  priceNaira,
  maxUses,
  freeWithFullFees,
  pay,
}: {
  priceNaira: number;
  maxUses: number;
  /** The school gives the PIN free once the term's fees are paid in full. */
  freeWithFullFees: boolean;
  /** Parent portal: the child and term to buy for. Student portal: left out. */
  pay?: { studentId: string; termId: string; providers: PayOption[] };
}) => {
  const price = formatNaira(priceNaira * 100);
  const onSale = priceNaira > 0;
  return (
    <Card className="flex max-w-2xl flex-col gap-4">
      <div className="flex items-start gap-3">
        <span className="bg-accent-soft text-accent-text grid size-11 shrink-0 place-items-center rounded-full">
          <LockKeyhole aria-hidden size={20} strokeWidth={1.75} />
        </span>
        <div className="flex flex-col gap-1.5">
          <h2 className="text-title text-fg">This report card needs a result PIN</h2>
          <p className="text-muted">
            The result is out. The school releases report cards with a result PIN
            {onSale ? ` (${price})` : ''}. Once a PIN exists for this term, the report card opens
            here and in the {pay ? 'student' : 'parent'} portal, and the PIN works {maxUses}{' '}
            {maxUses === 1 ? 'time' : 'times'} on the public result checker.
          </p>
          {freeWithFullFees ? (
            <p className="text-fg">
              The PIN is free once this term&apos;s school fees are paid in full.
              {pay ? (
                <>
                  {' '}
                  <Link
                    href={`/parent/children/${pay.studentId}/fees`}
                    className="text-accent-text underline underline-offset-2"
                  >
                    See the fees
                  </Link>
                  .
                </>
              ) : null}
            </p>
          ) : null}
        </div>
      </div>
      {pay ? (
        onSale && pay.providers.length > 0 ? (
          <div className="flex flex-col gap-2">
            <PayButton
              endpoint="/api/parent/results/pin"
              body={{ studentId: pay.studentId, termId: pay.termId }}
              providers={pay.providers}
            >
              Buy a result PIN ({price})
            </PayButton>
            <p className="text-muted text-sm">
              The PIN is {mailDelivers() ? 'emailed to you and ' : ''}shown on the receipt. You can
              also buy one with cash at the bursary.
            </p>
          </div>
        ) : (
          <p className="text-fg">
            Online payment is not available at the moment. Please buy a PIN at the bursary; the
            report card opens here as soon as it is issued.
          </p>
        )
      ) : (
        <p className="text-fg">
          Ask a parent or guardian to buy one in the parent portal
          {onSale ? (
            <>
              , or buy one on the{' '}
              <Link href="/results/buy" className="text-accent-text underline underline-offset-2">
                result checker page
              </Link>
            </>
          ) : null}
          . A PIN bought at the bursary opens it too.
        </p>
      )}
    </Card>
  );
};
