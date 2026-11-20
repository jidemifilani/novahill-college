import { GraduationCap } from 'lucide-react';

import { buttonClasses } from '@/components/ui/button';
import type { ThemeChoice } from '@/lib/theme';

import { CommandPalette } from './command-palette';
import { Crest } from './crest';
import { IntentLink } from './intent-link';
import { DesktopNav, MobileNav } from './site-nav';
import { ThemeToggle } from './theme-toggle';

/**
 * Floating glass navigation. The header deliberately has no primary button:
 * each page's hero owns the single primary call to action in the first
 * viewport (CLAUDE.md principle 01).
 */
export const SiteHeader = ({ schoolName, theme }: { schoolName: string; theme: ThemeChoice }) => (
  <header className="sticky top-0 z-40 px-3 pt-3 sm:px-4">
    <nav
      aria-label="Main"
      className="glass-strong shadow-depth mx-auto flex max-w-7xl items-center justify-between gap-2 rounded-xl py-2 pr-2 pl-3 sm:pl-4"
    >
      <IntentLink
        href="/"
        className="focus-visible:ring-accent flex min-h-11 items-center gap-2.5 rounded-md pr-2 outline-none focus-visible:ring-2"
      >
        <Crest />
        <span className="text-fg text-base font-bold tracking-tight whitespace-nowrap sm:text-[1.0625rem]">
          {schoolName}
        </span>
      </IntentLink>
      <DesktopNav />
      <div className="flex items-center gap-1">
        <CommandPalette />
        <ThemeToggle initial={theme} />
        <IntentLink
          href="/portal/login"
          className={buttonClasses('secondary', 'sm', 'hidden sm:inline-flex')}
        >
          <GraduationCap aria-hidden size={16} strokeWidth={1.75} />
          Portal
        </IntentLink>
        <MobileNav />
      </div>
    </nav>
  </header>
);
