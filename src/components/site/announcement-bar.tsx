import { ArrowRight, Megaphone } from 'lucide-react';

import { IntentLink } from '@/components/site/intent-link';
import { FRAME } from '@/components/ui/surface';
import { announcementShows, type ContentSettings } from '@/lib/content-settings';
import { cn } from '@/lib/utils';

import { TONE_CLASSES } from './announcement-tones';

/**
 * One line above the header, set under Website -> Content settings and shown
 * only between its dates. It scrolls away with the page.
 */
export const AnnouncementBar = ({
  announcement,
}: {
  announcement: ContentSettings['announcement'];
}) => {
  if (!announcementShows(announcement)) return null;
  const { text, linkHref, linkLabel, tone } = announcement;
  const linkClasses =
    'inline-flex min-h-11 items-center gap-1.5 font-bold underline decoration-2 underline-offset-4';
  return (
    <aside aria-label="Announcement" className={TONE_CLASSES[tone]}>
      <div
        className={cn(
          FRAME,
          'flex flex-wrap items-center justify-center gap-x-4 py-1 text-center text-[0.9375rem]',
        )}
      >
        <p className="inline-flex min-h-11 items-center gap-2 font-medium">
          <Megaphone aria-hidden size={16} strokeWidth={1.75} className="shrink-0" />
          {text}
        </p>
        {linkHref && linkLabel ? (
          linkHref.startsWith('/') ? (
            <IntentLink href={linkHref} className={linkClasses}>
              {linkLabel} <ArrowRight aria-hidden size={16} strokeWidth={2} />
            </IntentLink>
          ) : (
            <a href={linkHref} target="_blank" rel="noopener noreferrer" className={linkClasses}>
              {linkLabel} <ArrowRight aria-hidden size={16} strokeWidth={2} />
            </a>
          )
        ) : null}
      </div>
    </aside>
  );
};
