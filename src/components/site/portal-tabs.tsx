'use client';

import {
  BookOpen,
  CalendarRange,
  House,
  Globe,
  Shapes,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { usePathname } from 'next/navigation';

import { IntentLink } from '@/components/site/intent-link';
import { cn } from '@/lib/utils';

const ICONS = {
  home: House,
  children: Users,
  timetable: CalendarRange,
  homework: BookOpen,
  clubs: Shapes,
  account: UserRound,
  website: Globe,
} satisfies Record<string, LucideIcon>;

export type PortalTab = { href: string; label: string; icon: keyof typeof ICONS };

/** The portal's menu along the bottom of a phone, as in any other app. */
export const PortalTabs = ({ label, tabs }: { label: string; tabs: PortalTab[] }) => {
  const pathname = usePathname();
  // The longest match wins, so "/parent" is not lit on "/parent/account".
  const current = tabs
    .filter((tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
  return (
    <nav
      data-portal-tabs
      aria-label={label}
      className="no-print bg-surface border-line fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] sm:hidden"
    >
      <ul className="flex">
        {tabs.map((tab) => {
          const Icon = ICONS[tab.icon];
          const active = tab.href === current;
          return (
            <li key={tab.href} className="flex-1">
              <IntentLink
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'focus-visible:ring-accent flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-inset',
                  active ? 'text-accent-text' : 'text-muted',
                )}
              >
                <Icon aria-hidden size={24} strokeWidth={1.75} />
                {tab.label}
              </IntentLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
