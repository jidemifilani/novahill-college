import { ArrowRight, Check, Lock } from 'lucide-react';

import { IntentLink } from '@/components/site/intent-link';
import { Card } from '@/components/ui/surface';
import { nextStep, type SheetProgress } from '@/server/score-progress';

/** A teacher's score sheets, unfinished ones first, each saying what is left to do. */
export const SheetProgressList = ({
  sheets,
  termId,
}: {
  sheets: SheetProgress[];
  termId: string;
}) => (
  <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {sheets.map((sheet) => {
      const done = sheet.students > 0 && sheet.complete >= sheet.students;
      const Icon = sheet.published ? Lock : done ? Check : ArrowRight;
      const share = sheet.students > 0 ? Math.round((sheet.complete / sheet.students) * 100) : 0;
      return (
        <li key={`${sheet.classId}:${sheet.subjectId}`}>
          <IntentLink
            href={`/admin/results/sheet?classId=${sheet.classId}&subjectId=${sheet.subjectId}&termId=${termId}`}
            className="group focus-visible:ring-accent block h-full rounded-lg outline-none focus-visible:ring-2"
          >
            <Card className="press group-hover:border-line-strong flex h-full flex-col gap-3 transition-colors">
              <span className="flex items-start justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="text-fg font-semibold">{sheet.subjectName}</span>
                  <span className="text-muted text-sm">{sheet.className}</span>
                </span>
                <Icon
                  aria-hidden
                  size={20}
                  strokeWidth={1.75}
                  className={done && !sheet.published ? 'text-success' : 'text-accent-text'}
                />
              </span>
              <span
                aria-hidden
                className="bg-surface-strong mt-auto block h-2 overflow-hidden rounded-full"
              >
                <span
                  className="bg-accent block h-full rounded-full"
                  style={{ width: `${share}%` }}
                />
              </span>
              <span className="text-muted flex justify-between gap-3 text-sm">
                <span>{nextStep(sheet)}</span>
                <span className="tabular-nums">
                  {sheet.complete} of {sheet.students}
                  <span className="sr-only"> students complete</span>
                </span>
              </span>
            </Card>
          </IntentLink>
        </li>
      );
    })}
  </ul>
);
