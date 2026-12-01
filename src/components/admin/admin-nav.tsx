'use client';

import {
  Archive,
  BookMarked,
  BookOpenText,
  BriefcaseBusiness,
  MailOpen,
  Bus,
  Shapes,
  UserCheck,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  DatabaseBackup,
  CreditCard,
  FilePenLine,
  ShieldHalf,
  GraduationCap,
  FileSpreadsheet,
  ImagePlus,
  KeyRound,
  Images,
  LayoutDashboard,
  LockKeyhole,
  Mail,
  Megaphone,
  MessageSquareQuote,
  Menu as MenuIcon,
  NotebookPen,
  Newspaper,
  Palette,
  Rocket,
  ScrollText,
  Send,
  Settings,
  ShieldCheck,
  UserCog,
  Receipt,
  Trophy,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { IntentLink } from '@/components/site/intent-link';
import { Button } from '@/components/ui/button';
// The sheet (Radix Dialog) loads on first open, pre-warmed on hover or focus,
// so it is not part of every page's first download.
const loadSheet = () => import('@/components/ui/dialog-impl').then((module) => module.Sheet);
const Sheet = dynamic(loadSheet, { ssr: false });
import { cn } from '@/lib/utils';

export type AdminNavItem = {
  href: string;
  label: string;
  icon: AdminIcon;
  badge?: number | undefined;
  section: string;
};

const ICONS = {
  dashboard: LayoutDashboard,
  admissions: ClipboardList,
  messages: Mail,
  // Shared with testimonials: every icon here is in every staff page's first download.
  whatsapp: MessageSquareQuote,
  students: Users,
  results: FileSpreadsheet,
  academics: BookMarked,
  news: Newspaper,
  events: CalendarDays,
  announcements: Megaphone,
  fees: Wallet,
  staff: UserCog,
  roles: ShieldCheck,
  audit: ScrollText,
  settings: Settings,
  privacy: LockKeyhole,
  notifications: Send,
  billing: Receipt,
  attendance: ClipboardCheck,
  timetable: CalendarRange,
  homework: NotebookPen,
  lessonNotes: BookOpenText,
  launch: Rocket,
  gallery: Images,
  testimonials: MessageSquareQuote,
  examResults: Trophy,
  payments: CreditCard,
  pages: FilePenLine,
  media: ImagePlus,
  theme: Palette,
  resultPins: KeyRound,
  records: Archive,
  backups: DatabaseBackup,
  careers: BriefcaseBusiness,
  alumni: GraduationCap,
  safeguarding: ShieldHalf,
  pickup: UserCheck,
  transport: Bus,
  clubs: Shapes,
  newsletter: MailOpen,
} satisfies Record<string, LucideIcon>;

export type AdminIcon = keyof typeof ICONS;

const isActive = (pathname: string, href: string) =>
  href === '/admin' ? pathname === '/admin' : pathname === href || pathname.startsWith(`${href}/`);

const NavList = ({ items, onNavigate }: { items: AdminNavItem[]; onNavigate?: () => void }) => {
  const pathname = usePathname();
  const sections = [...new Set(items.map((item) => item.section))];
  return (
    <div className="flex flex-col gap-5">
      {sections.map((section) => (
        <div key={section} className="flex flex-col gap-1">
          <p className="text-subtle px-3 text-[0.7rem] font-semibold tracking-[0.16em] uppercase">
            {section}
          </p>
          <ul className="flex flex-col gap-0.5">
            {items
              .filter((item) => item.section === section)
              .map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <IntentLink
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'nav-weight press focus-visible:ring-accent relative isolate flex min-h-11 items-center gap-3 rounded-md px-3 text-sm outline-none focus-visible:ring-2',
                        active ? 'text-fg' : 'text-muted hover:bg-glass-strong hover:text-fg',
                      )}
                    >
                      {active ? (
                        <span
                          aria-hidden
                          className={cn(
                            'bg-accent-soft absolute inset-0 -z-10 rounded-md',
                            // Only the always-visible rail morphs; the phone sheet does not.
                            !onNavigate && '[view-transition-name:admin-nav-pill]',
                          )}
                        />
                      ) : null}
                      <Icon
                        aria-hidden
                        size={20}
                        strokeWidth={1.75}
                        className={active ? 'text-accent-text' : undefined}
                      />
                      <span className="flex-1">{item.label}</span>
                      {item.badge ? (
                        <span className="bg-accent text-on-accent min-w-6 rounded-full px-1.5 text-center text-xs font-bold tabular-nums">
                          {item.badge}
                          <span className="sr-only"> waiting</span>
                        </span>
                      ) : null}
                    </IntentLink>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </div>
  );
};

export const AdminSidebar = ({ items }: { items: AdminNavItem[] }) => (
  <nav
    aria-label="Staff area"
    className="glass sticky top-4 hidden max-h-[calc(100dvh-2rem)] w-64 shrink-0 overflow-y-auto rounded-xl p-3 lg:block"
  >
    <NavList items={items} />
  </nav>
);

export const AdminMobileNav = ({ items }: { items: AdminNavItem[] }) => {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden"
        aria-label="Open staff menu"
        aria-expanded={open}
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
        onPointerEnter={() => void loadSheet()}
        onFocus={() => void loadSheet()}
      >
        <MenuIcon aria-hidden size={24} strokeWidth={1.75} />
      </Button>
      {mounted ? (
        <Sheet open={open} onOpenChange={setOpen} title="Staff menu">
          <nav aria-label="Staff area (mobile)">
            <NavList items={items} onNavigate={() => setOpen(false)} />
          </nav>
        </Sheet>
      ) : null}
    </>
  );
};
