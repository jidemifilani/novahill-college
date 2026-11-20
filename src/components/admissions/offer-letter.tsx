import { Crest } from '@/components/site/crest';
import { Card } from '@/components/ui/surface';
import { FEE_FREQUENCY_LABEL } from '@/lib/labels';
import { formatNaira } from '@/lib/money';
import { formatDateLong } from '@/lib/utils';

type OfferLetterData = {
  application: {
    reference: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    guardianName: string;
    address: string;
    sessionLabel: string;
    offerAcceptedAt: Date | null;
  };
  school: {
    schoolName: string;
    address: string;
    phone: string;
    email: string;
    principalName: string;
  };
  ops: {
    acceptanceFeeNaira: number;
    bankName: string;
    bankAccountName: string;
    bankAccountNumber: string;
  };
  offeredAt: Date;
  deadline: Date;
  resumption: Date | null;
  entryLevelLabel: string;
  fees: {
    id: string;
    label: string;
    amountKobo: number;
    frequency: keyof typeof FEE_FREQUENCY_LABEL;
  }[];
};

/** The offer of admission (recommendation 28), printable from the browser. */
export const OfferLetter = ({ letter }: { letter: OfferLetterData }) => {
  const { application, school, ops } = letter;
  const child = [application.firstName, application.middleName, application.lastName]
    .filter(Boolean)
    .join(' ');
  const hasBank = Boolean(ops.bankName && ops.bankAccountNumber);
  return (
    <Card className="print-card flex flex-col gap-5 text-[0.95rem] leading-relaxed">
      <header className="border-line flex flex-wrap items-center gap-3 border-b pb-5">
        <Crest size={52} />
        <div className="flex flex-col">
          <span className="text-fg text-xl font-bold">{school.schoolName}</span>
          <span className="text-muted text-sm">{school.address}</span>
          <span className="text-muted text-sm">
            {school.phone} · {school.email}
          </span>
        </div>
      </header>
      <div className="text-muted flex flex-wrap justify-between gap-2 text-sm">
        <span>Ref: {application.reference}</span>
        <span>{formatDateLong(letter.offeredAt)}</span>
      </div>
      <p className="text-fg">
        {application.guardianName}
        <br />
        {application.address}
      </p>
      <h2 className="text-fg text-lg font-bold">
        Offer of admission: {child}, {letter.entryLevelLabel}, {application.sessionLabel}
      </h2>
      <p className="text-fg">Dear {application.guardianName},</p>
      <p className="text-fg">
        Following the entrance assessment and interview, we are delighted to offer {child} a place
        in {letter.entryLevelLabel} for the {application.sessionLabel} academic session.
      </p>
      <p className="text-fg">
        Please accept this offer by <strong>{formatDateLong(letter.deadline)}</strong>
        {ops.acceptanceFeeNaira > 0
          ? `, by paying the acceptance fee of ${formatNaira(ops.acceptanceFeeNaira * 100)} online or by bank transfer`
          : ''}
        . After that date the place may be offered to another child.
      </p>
      {hasBank && ops.acceptanceFeeNaira > 0 ? (
        <p className="text-fg">
          Bank transfer: {ops.bankName}, {ops.bankAccountName}, account number{' '}
          <span className="tabular-nums">{ops.bankAccountNumber}</span>. Use reference{' '}
          {application.reference}.
        </p>
      ) : null}
      {letter.fees.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-fg font-semibold">Fees for {letter.entryLevelLabel}</h3>
          <table className="w-full text-sm">
            <tbody>
              {letter.fees.map((fee) => (
                <tr key={fee.id} className="border-line border-b last:border-b-0">
                  <td className="text-fg py-1.5">{fee.label}</td>
                  <td className="text-muted py-1.5">{FEE_FREQUENCY_LABEL[fee.frequency]}</td>
                  <td className="text-fg py-1.5 text-right tabular-nums">
                    {formatNaira(fee.amountKobo)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <div className="flex flex-col gap-1">
        <h3 className="text-fg font-semibold">Next steps</h3>
        <ol className="text-fg list-decimal pl-5">
          <li>Accept the offer by the date above.</li>
          <li>
            Bring the original birth certificate, the last two school reports and four passport
            photographs to the admissions office.
          </li>
          <li>
            {letter.resumption
              ? `School resumes on ${formatDateLong(letter.resumption)}. Uniform and book lists are given at registration.`
              : 'The resumption date and uniform list follow by email.'}
          </li>
        </ol>
      </div>
      <p className="text-fg">We look forward to welcoming {application.firstName} to the school.</p>
      <p className="text-fg">
        Yours sincerely,
        <br />
        <strong>{school.principalName}</strong>
        <br />
        Principal
      </p>
      {application.offerAcceptedAt ? (
        <p className="bg-success-soft text-success rounded-md px-3 py-2 text-sm font-semibold">
          Offer accepted on {formatDateLong(application.offerAcceptedAt)}.
        </p>
      ) : null}
    </Card>
  );
};
