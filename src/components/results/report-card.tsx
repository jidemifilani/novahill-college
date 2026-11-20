import { Badge, Card, Stat } from '@/components/ui/surface';
import { ordinal } from '@/lib/grading';
import { cn } from '@/lib/utils';
import type { ReportCard } from '@/server/result-service';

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
}: {
  report: ReportCard;
  schoolName: string;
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
  </div>
);
