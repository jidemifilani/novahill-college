import { Card, Stat } from '@/components/ui/surface';

type Summary = {
  days: number;
  present: number;
  late: number;
  absent: number;
  excused: number;
  rate: number | null;
};

/** This term's register, for the student and parent portals. */
export const AttendanceSummary = ({
  summary,
  termLabel,
}: {
  summary: Summary;
  termLabel: string;
}) => (
  <Card as="section" aria-labelledby="attendance-heading" className="flex flex-col gap-3">
    <h2 id="attendance-heading" className="text-fg text-lg font-semibold">
      Attendance, {termLabel}
    </h2>
    {summary.days === 0 ? (
      <p className="text-muted text-sm">No registers have been taken yet this term.</p>
    ) : (
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <Stat
          label="Attendance"
          value={`${summary.rate ?? 0}%`}
          hint={`${summary.days} school days`}
        />
        <Stat label="Present" value={String(summary.present)} />
        <Stat label="Late" value={String(summary.late)} />
        <Stat
          label="Absent"
          value={String(summary.absent)}
          hint={summary.excused ? `${summary.excused} excused` : undefined}
        />
      </div>
    )}
  </Card>
);
