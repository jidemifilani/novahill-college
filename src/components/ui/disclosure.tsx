'use client';

import * as AccordionPrimitive from '@radix-ui/react-accordion';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utils';

/** Accordion and tabs: component state changes animate in 200-280ms. */

export const Accordion = ({
  items,
}: {
  items: { id: string; question: string; answer: ReactNode }[];
}) => (
  <AccordionPrimitive.Root type="single" collapsible className="flex flex-col gap-3">
    {items.map((item) => (
      <AccordionPrimitive.Item
        key={item.id}
        value={item.id}
        className="glass overflow-hidden rounded-lg"
      >
        <AccordionPrimitive.Header>
          <AccordionPrimitive.Trigger className="group text-fg focus-visible:ring-accent flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset">
            {item.question}
            <ChevronDown
              aria-hidden
              size={20}
              strokeWidth={1.75}
              className="text-muted ease-out-expo shrink-0 transition-transform duration-250 group-data-[state=open]:rotate-180"
            />
          </AccordionPrimitive.Trigger>
        </AccordionPrimitive.Header>
        <AccordionPrimitive.Content className="text-muted px-5 pb-5 text-[0.9375rem] leading-relaxed data-[state=open]:animate-[rise-in_240ms_var(--ease-out-expo)]">
          {item.answer}
        </AccordionPrimitive.Content>
      </AccordionPrimitive.Item>
    ))}
  </AccordionPrimitive.Root>
);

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
