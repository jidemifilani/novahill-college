import { BREAKS, PERIODS, SCHOOL_DAYS } from '@/lib/timetable';
import type { TimetableCell } from '@/server/timetable-service';

/**
 * A read-only week, for students, parents and staff. On a phone the table
 * scrolls inside its card, never the page.
 */
export const TimetableView = ({ cells, caption }: { cells: TimetableCell[]; caption: string }) => {
  const byKey = new Map(cells.map((cell) => [`${cell.dayOfWeek}-${cell.period}`, cell]));
  return (
    <div className="glass overflow-x-auto rounded-lg">
      <table className="w-full min-w-[44rem] border-collapse text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-line border-b">
            <th scope="col" className="text-subtle w-24 px-3 py-3 text-xs font-semibold uppercase">
              Time
            </th>
            {SCHOOL_DAYS.map(([day, name]) => (
              <th
                key={day}
                scope="col"
                className="text-subtle px-3 py-3 text-xs font-semibold uppercase"
              >
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PERIODS.flatMap(({ period, starts, ends }) => {
            const breakAfter = BREAKS.find((entry) => entry.after === period);
            const row = (
              <tr key={period} className="border-line border-b">
                <th scope="row" className="text-subtle px-3 py-2 text-xs font-normal tabular-nums">
                  {starts}
                  <span className="block">{ends}</span>
                </th>
                {SCHOOL_DAYS.map(([day]) => {
                  const cell = byKey.get(`${day}-${period}`);
                  return (
                    <td key={day} className="px-3 py-2 align-top">
                      {cell?.subjectName ? (
                        <>
                          <span className="text-fg block font-medium">{cell.subjectName}</span>
                          {cell.teacherName ? (
                            <span className="text-subtle block text-xs">{cell.teacherName}</span>
                          ) : null}
                        </>
                      ) : cell?.label ? (
                        <span className="text-muted">{cell.label}</span>
                      ) : (
                        <span className="text-subtle">-</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            );
            return breakAfter
              ? [
                  row,
                  <tr key={`break-${period}`} className="border-line bg-glass-strong border-b">
                    <th
                      scope="row"
                      className="text-subtle px-3 py-1.5 text-xs font-normal tabular-nums"
                    >
                      {breakAfter.starts}
                    </th>
                    <td
                      colSpan={5}
                      className="text-muted px-3 py-1.5 text-xs font-semibold tracking-wide uppercase"
                    >
                      {breakAfter.label}
                    </td>
                  </tr>,
                ]
              : [row];
          })}
        </tbody>
      </table>
    </div>
  );
};
