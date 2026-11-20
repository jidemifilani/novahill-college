'use client';

import Link, { type LinkProps } from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, type AnchorHTMLAttributes, type ReactNode } from 'react';

/**
 * "Predictive" navigation as CLAUDE.md section 2.4 defines it: prefetch and
 * pre-warm, never guess clicks. Next already prefetches links entering the
 * viewport; this adds a full prefetch after 80ms of hover or keyboard focus,
 * which is a strong signal of intent. Nothing navigates until the user clicks.
 */

type IntentLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> &
  LinkProps & { children: ReactNode; href: string };

const DWELL_MS = 80;

export const IntentLink = ({
  href,
  children,
  onMouseEnter,
  onMouseLeave,
  onFocus,
  ...props
}: IntentLinkProps) => {
  const router = useRouter();
  const timer = useRef<number | null>(null);

  const arm = () => {
    if (timer.current !== null) return;
    timer.current = window.setTimeout(() => router.prefetch(href), DWELL_MS);
  };
  const disarm = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  return (
    <Link
      href={href}
      onMouseEnter={(event) => {
        arm();
        onMouseEnter?.(event);
      }}
      onMouseLeave={(event) => {
        disarm();
        onMouseLeave?.(event);
      }}
      onFocus={(event) => {
        arm();
        onFocus?.(event);
      }}
      {...props}
    >
      {children}
    </Link>
  );
};

/** Pre-warms the likely next step of a flow, e.g. admissions -> apply. */
export const PrefetchNext = ({ href }: { href: string }) => {
  const router = useRouter();
  useEffect(() => {
    const idle = window.setTimeout(() => router.prefetch(href), 600);
    return () => window.clearTimeout(idle);
  }, [href, router]);
  return null;
};
