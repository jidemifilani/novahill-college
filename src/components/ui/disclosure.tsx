'use client';

import * as TabsPrimitive from '@radix-ui/react-tabs';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** Accordion and tabs: component state changes animate in 200-280ms. */

// The accordion lives in its own module (accordion.tsx); re-exported for existing imports.
export { Accordion } from './accordion';

export const Tabs = TabsPrimitive.Root;

export const TabList = ({
  children,
  label,
  className,
}: {
  children: ReactNode;
  label: string;
  className?: string;
}) => (
  <TabsPrimitive.List
    aria-label={label}
    className={cn('glass inline-flex flex-wrap gap-1 rounded-lg p-1', className)}
  >
    {children}
  </TabsPrimitive.List>
);

export const Tab = ({ value, children }: { value: string; children: ReactNode }) => (
  <TabsPrimitive.Trigger
    value={value}
    className="nav-weight text-muted data-[state=active]:bg-accent data-[state=active]:text-on-accent focus-visible:ring-accent min-h-11 cursor-pointer rounded-md px-4 text-sm outline-none focus-visible:ring-2 data-[state=active]:font-semibold"
  >
    {children}
  </TabsPrimitive.Trigger>
);

export const TabPanel = ({
  value,
  children,
  className,
}: {
  value: string;
  children: ReactNode;
  className?: string;
}) => (
  <TabsPrimitive.Content
    value={value}
    className={cn(
      'mt-6 outline-none data-[state=active]:animate-[rise-in_240ms_var(--ease-out-expo)]',
      className,
    )}
  >
    {children}
  </TabsPrimitive.Content>
);
