'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts';

/**
 * Applications per month: one series, so one validated hue (--color-chart),
 * no legend box (the heading names it), thin bars with 4px rounded data ends
 * anchored to the baseline, a recessive grid, a hover tooltip per bar, and a
 * table view for screen readers and anyone who prefers numbers.
 */

type Point = { month: string; count: number };

const monthLabel = (key: string) => {
  const [year, month] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('en-NG', { month: 'short', timeZone: 'UTC' }).format(
    new Date(Date.UTC(year ?? 2026, (month ?? 1) - 1, 1)),
  );
};

const ChartTooltip = ({ active, payload }: TooltipContentProps) => {
  const point = payload?.[0]?.payload as (Point & { label: string }) | undefined;
  if (!active || !point) return null;
  return (
    <div className="glass-strong shadow-depth rounded-md px-3 py-2 text-sm">
      <p className="text-muted">{point.label}</p>
      <p className="text-fg font-semibold tabular-nums">
        {point.count} {point.count === 1 ? 'application' : 'applications'}
      </p>
    </div>
  );
};

export const ApplicationsChart = ({ data }: { data: Point[] }) => {
  const rows = data.map((point) => ({ ...point, label: monthLabel(point.month) }));
  return (
    <figure className="flex flex-col gap-3">
      <div className="h-64 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          {/* The chart is hidden from screen readers (the table below carries the
              numbers), so Recharts' keyboard layer would be a focus stop that
              announces nothing: turn it off. */}
          <BarChart
            accessibilityLayer={false}
            data={rows}
            margin={{ top: 8, right: 8, bottom: 0, left: -16 }}
            barCategoryGap="38%"
          >
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={{ stroke: 'var(--color-line-strong)' }}
              tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
              width={40}
            />
            <Tooltip content={ChartTooltip} cursor={{ fill: 'var(--color-glass-strong)' }} />
            <Bar
              dataKey="count"
              fill="var(--color-chart)"
              radius={[4, 4, 0, 0]}
              maxBarSize={36}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="text-accent-text min-h-11 cursor-pointer py-2 font-semibold">
          Show as a table
        </summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">Applications received per month</caption>
          <thead>
            <tr className="border-line border-b">
              <th scope="col" className="text-subtle py-2 font-semibold">
                Month
              </th>
              <th scope="col" className="text-subtle py-2 text-right font-semibold">
                Applications
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.month} className="border-line border-b last:border-b-0">
                <td className="text-fg py-1.5">{row.label}</td>
                <td className="text-fg py-1.5 text-right tabular-nums">{row.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
};
