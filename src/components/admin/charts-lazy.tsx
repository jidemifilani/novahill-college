'use client';

import dynamic from 'next/dynamic';

import { Skeleton } from '@/components/ui/feedback';

/**
 * Recharts is the largest library in the staff area, so the chart loads after
 * the dashboard's figures are on screen. The placeholder reserves the chart's
 * exact height, so nothing shifts when it arrives (CLS budget, section 8).
 */
export const ApplicationsChart = dynamic(
  () => import('./charts').then((module) => module.ApplicationsChart),
  {
    ssr: false,
    loading: () => (
      <div className="flex flex-col gap-3" role="status" aria-label="Loading chart">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-6 w-32" />
      </div>
    ),
  },
);
