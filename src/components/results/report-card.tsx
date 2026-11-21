import { Badge, Card, Stat } from '@/components/ui/surface';
import { ordinal } from '@/lib/grading';
import { AFFECTIVE_TRAITS, PSYCHOMOTOR_SKILLS, RATING_LABEL } from '@/lib/report-ratings';
import { cn, formatDateLong } from '@/lib/utils';
import type { ReportExtras } from '@/server/report-service';
import type { ReportCard } from '@/server/result-service';

const RatingTable = ({
  title,
  items,
  ratings,
}: {
  title: string;
  items: readonly (readonly [string, string])[];
  ratings: Record<string, number | null>;
}) => (
  <div className="flex flex-col gap-2">
    <h3 className="text-fg text-sm font-semibold">{title}</h3>
    <table className="w-full text-sm">
      <caption className="sr-only">{title}, rated 1 (needs attention) to 5 (excellent)</caption>
      <tbody>
        {items.map(([key, label]) => {
          const value = ratings[key] ?? null;
          return (
            <tr key={key} className="border-line border-b last:border-b-0">
              <th scope="row" className="text-muted py-1.5 text-left font-normal">
                {label}
              </th>
              <td className="text-fg py-1.5 text-right">
                {value ? (
                  <>
                    <span className="font-semibold tabular-nums">{value}</span>
                    <span className="text-subtle ml-1.5">{RATING_LABEL[value]}</span>
                  </>
                ) : (
                  <span className="text-subtle">-</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

/** Remarks, ratings, attendance, next term and the verification QR code. */
const ReportExtrasView = ({ extras }: { extras: ReportExtras }) => {
  const hasRatings = Object.values(extras.ratings).some((value) => value !== null);
  return (
    <Card className="print-card grid gap-6 lg:grid-cols-[1fr_1fr_auto]">
      <div className="flex flex-col gap-4">
        <div>
          <h3 className="text-fg text-sm font-semibold">Attendance</h3>
          <p className="text-muted text-sm">
            {extras.daysOpened !== null && extras.daysPresent !== null
              ? `Present ${extras.daysPresent} of ${extras.daysOpened} school days (${Math.round((extras.daysPresent / Math.max(1, extras.daysOpened)) * 100)}%).`
              : 'Not recorded.'}
          </p>
        </div>
        <div>
          <h3 className="text-fg text-sm font-semibold">Form teacher&apos;s remark</h3>
          <p className="text-muted text-sm">{extras.teacherRemark ?? 'No remark yet.'}</p>
        </div>
        <div>
          <h3 className="text-fg text-sm font-semibold">Principal&apos;s remark</h3>
          <p className="text-muted text-sm">{extras.principalRemark ?? 'No remark yet.'}</p>
        </div>
        <div>
          <h3 className="text-fg text-sm font-semibold">Next term begins</h3>
          <p className="text-muted text-sm">
            {extras.nextTermBegins ? formatDateLong(extras.nextTermBegins) : 'To be announced.'}
          </p>
        </div>
      </div>
      {hasRatings ? (
        <div className="flex flex-col gap-4">
          <RatingTable title="Conduct" items={AFFECTIVE_TRAITS} ratings={extras.ratings} />
          <RatingTable title="Skills" items={PSYCHOMOTOR_SKILLS} ratings={extras.ratings} />
        </div>
      ) : (
        <div />
      )}
      <figure className="flex flex-col items-center gap-2 self-start">
        {/* Black on white so any phone camera reads it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={extras.verification.qrDataUri}
          alt="QR code to check this report card is genuine"
          width={112}
          height={112}
          className="rounded-md bg-white p-1.5"
        />
        <figcaption className="text-subtle max-w-[9rem] text-center text-xs">
          Scan to confirm this report card is genuine.
        </figcaption>
      </figure>
    </Card>
  );
};

/**
 * One term's report card. Used by the student portal and the staff area, so
 * both always show identical numbers. Grades are text plus colour, never
 * colour alone.
 */

const gradeTone = (grade: string | null) => {
  if (!grade) return 'text-subtle';
  if (grade === 'A1' || grade.startsWith('B')) return 'text-success';
  if (grade.startsWith('C')) return 'text-accent-text';
  if (grade === 'F9') return 'text-danger';
  return 'text-warning';
};

export const ReportCardView = ({
  report,
  schoolName,
  extras,
}: {
  report: ReportCard;
  schoolName: string;
  extras?: ReportExtras;
}) => (
  <div className="flex flex-col gap-6">
    <Card holo className="grid gap-6 sm:grid-cols-[1.5fr_1fr_1fr_1fr]">
      <div>
        <p className="text-subtle text-sm">{schoolName}</p>
        <p className="text-fg text-lg font-semibold">{report.student.name}</p>
        <p className="text-muted text-sm">
          {report.student.admissionNumber} · {report.className}
        </p>
      </div>
      <Stat label="Average" value={report.average !== null ? report.average.toFixed(1) : '-'} />
      <Stat
        label="Position"
        value={report.position !== null ? ordinal(report.position) : '-'}
        hint={report.position !== null ? `of ${report.classSize}` : undefined}
      />
      <Stat
        label="Credits (C6 or better)"
        value={report.credits}
        hint={`of ${report.subjects.length} subjects`}
      />
    </Card>

    <div className="glass overflow-x-auto rounded-lg">
      <table className="w-full min-w-[40rem] text-left text-sm">
        <caption className="sr-only">
          Scores for {report.termLabel}: two tests out of 20, an exam out of 60, total out of 100
        </caption>
        <thead>
          <tr className="border-line border-b">
            {[
              'Subject',
              'Test 1 (20)',
              'Test 2 (20)',
              'Exam (60)',
              'Total',
              'Grade',
              'Class average',
            ].map((heading, index) => (
              <th
                key={heading}
                scope="col"
                className={cn(
                  'text-subtle px-4 py-3 text-xs font-semibold tracking-wide uppercase',
                  index > 0 && 'text-right',
                )}
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.subjects.map((subject) => (
            <tr key={subject.name} className="border-line border-b last:border-b-0">
              <th scope="row" className="text-fg px-4 py-3 font-medium">
                {subject.name}
              </th>
              <td className="text-muted px-4 py-3 text-right tabular-nums">{subject.ca1 ?? '-'}</td>
              <td className="text-muted px-4 py-3 text-right tabular-nums">{subject.ca2 ?? '-'}</td>
              <td className="text-muted px-4 py-3 text-right tabular-nums">
                {subject.exam ?? '-'}
              </td>
              <td className="text-fg px-4 py-3 text-right font-semibold tabular-nums">
                {subject.total ?? '-'}
              </td>
              <td className="px-4 py-3 text-right">
                {subject.grade ? (
                  <span className={cn('font-bold', gradeTone(subject.grade))}>
                    {subject.grade}
                    <span className="text-subtle ml-1.5 font-normal">{subject.remark}</span>
                  </span>
                ) : (
                  <Badge tone="neutral">Incomplete</Badge>
                )}
              </td>
              <td className="text-muted px-4 py-3 text-right tabular-nums">
                {subject.classAverage?.toFixed(1) ?? '-'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {extras ? <ReportExtrasView extras={extras} /> : null}
  </div>
);
