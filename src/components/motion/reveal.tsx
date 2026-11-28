import type { ReactNode } from 'react';

/**
 * Scroll-reveal markers. These render ordinary, fully visible HTML; the
 * RevealController (loaded after the page is idle) animates whatever is
 * still below the fold when it starts. So:
 *  - nothing on the first screen is ever hidden (no delay to the largest paint),
 *  - without JavaScript, or if the script fails, everything is simply shown,
 *  - no animation code is part of any page's first download.
 */

type BlockTag = 'div' | 'ul' | 'ol' | 'section';

/** One block that rises into view. */
export const Reveal = ({
  children,
  className,
  as: Tag = 'div',
}: {
  children: ReactNode;
  className?: string;
  as?: BlockTag;
}) => (
  <Tag data-reveal="" className={className}>
    {children}
  </Tag>
);

/** A list whose items arrive one after another (60 ms apart). */
export const RevealGroup = ({
  children,
  className,
  as: Tag = 'ul',
}: {
  children: ReactNode;
  className?: string;
  as?: BlockTag;
}) => (
  <Tag data-reveal-group="" className={className}>
    {children}
  </Tag>
);

export const RevealItem = ({
  children,
  className,
  as: Tag = 'li',
}: {
  children: ReactNode;
  className?: string;
  as?: 'li' | 'div';
}) => (
  <Tag data-reveal="" className={className}>
    {children}
  </Tag>
);
