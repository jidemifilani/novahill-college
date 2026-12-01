import { GraduationCap } from 'lucide-react';

import { buttonClasses } from '@/components/ui/button';
import { FRAME } from '@/components/ui/surface';
import { cn } from '@/lib/utils';
import type { ThemeChoice } from '@/lib/theme';

import { CommandPalette } from './command-palette';
import { Crest } from './crest';
import { IntentLink } from './intent-link';
import { DesktopNav, MobileNav, type MenuItem } from './site-nav';
import { ThemeToggle } from './theme-toggle';

/**
 * Floating glass navigation, aligned to the page frame. The full menu shows
 * from 1280px; below that the menu button opens it (at 1024px the links do not
 * fit beside the search and portal buttons). The header deliberately has no primary button:
 * each page's hero owns the single primary call to action in the first
 * viewport (CLAUDE.md principle 01).
 */
export const SiteHeader = ({
  schoolName,
  theme,
  menu,
}: {
  schoolName: string;
  /** Null when the school has turned the light/dark switch off. */
  theme: ThemeChoice | null;
  menu: MenuItem[];
}) => (
  <header className={cn(FRAME, 'sticky top-0 z-40 pt-3')}>
    <nav
      aria-label="Main"
      className="glass-strong shadow-depth flex items-center justify-between gap-2 rounded-(--radius-control) py-2 pr-2 pl-3 sm:pl-4"
    >
      <IntentLink
        href="/"
        className="focus-visible:ring-accent flex min-h-11 items-center gap-2.5 rounded-(--radius-control) pr-2 outline-none focus-visible:ring-2"
      >
        <Crest />
        <span className="text-fg font-display text-base font-extrabold tracking-tight whitespace-nowrap sm:text-[1.125rem]">
          {schoolName}
        </span>
      </IntentLink>
      <DesktopNav items={menu} />
      <div className="flex items-center gap-1">
        <CommandPalette />
        {theme ? <ThemeToggle initial={theme} /> : null}
        <IntentLink
          href="/portal/login"
          className={buttonClasses('secondary', 'sm', 'hidden sm:inline-flex')}
        >
          <GraduationCap aria-hidden size={16} strokeWidth={1.75} />
          Portal
        </IntentLink>
        <MobileNav items={menu} />
      </div>
    </nav>
  </header>
);
