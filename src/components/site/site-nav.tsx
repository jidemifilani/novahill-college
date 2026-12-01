'use client';

import { Menu as MenuIcon } from 'lucide-react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
// The sheet (Radix Dialog) loads on first open, pre-warmed on hover or focus,
// so it is not part of every page's first download.
const loadSheet = () => import('@/components/ui/dialog-impl').then((module) => module.Sheet);
const Sheet = dynamic(loadSheet, { ssr: false });
import { cn } from '@/lib/utils';

import { IntentLink } from './intent-link';

export type MenuItem = { href: string; label: string };

const isActive = (pathname: string, href: string) =>
  pathname === href || pathname.startsWith(`${href}/`);

/**
 * Desktop links: weight morphs 500 -> 600 on hover, focus and the current
 * page, and the highlight slides from the old page's link to the new one,
 * so the eye follows where it went.
 */
export const DesktopNav = ({ items }: { items: MenuItem[] }) => {
  const pathname = usePathname();
  return (
    <ul className="hidden items-center gap-1 xl:flex">
      {items.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href}>
            <IntentLink
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'nav-weight focus-visible:ring-accent relative isolate inline-flex min-h-11 items-center rounded-(--radius-control) px-3.5 text-[0.9375rem] outline-none focus-visible:ring-2',
                active ? 'text-fg' : 'text-muted hover:text-fg',
              )}
            >
              {active ? (
                <span
                  aria-hidden
                  className="bg-accent-soft absolute inset-0 -z-10 rounded-(--radius-control) [view-transition-name:site-nav-pill]"
                />
              ) : null}
              {item.label}
            </IntentLink>
          </li>
        );
      })}
    </ul>
  );
};

export const MobileNav = ({ items }: { items: MenuItem[] }) => {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="xl:hidden"
        aria-label="Open menu"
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
        <Sheet open={open} onOpenChange={setOpen} title="Menu">
          <nav aria-label="Mobile">
            <ul className="flex flex-col gap-1">
              {items.map((item) => (
                <li key={item.href}>
                  <IntentLink
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={isActive(pathname, item.href) ? 'page' : undefined}
                    className={cn(
                      'nav-weight focus-visible:ring-accent flex min-h-12 items-center rounded-md px-3 text-base outline-none focus-visible:ring-2',
                      isActive(pathname, item.href)
                        ? 'bg-accent-soft text-fg'
                        : 'text-muted hover:text-fg',
                    )}
                  >
                    {item.label}
                  </IntentLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="border-line mt-auto flex flex-col gap-2 border-t pt-4">
            <IntentLink
              href="/admissions/apply"
              onClick={() => setOpen(false)}
              className="bg-accent text-on-accent holo-edge press flex min-h-12 items-center justify-center rounded-md font-semibold"
            >
              Apply for admission
            </IntentLink>
            <IntentLink
              href="/portal/login"
              onClick={() => setOpen(false)}
              className="glass press text-fg flex min-h-12 items-center justify-center rounded-md font-semibold"
            >
              Student portal
            </IntentLink>
          </div>
        </Sheet>
      ) : null}
    </>
  );
};
