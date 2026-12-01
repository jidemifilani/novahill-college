import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/lib/utils';

import { StoryPins } from './story-pins';

/**
 * The home page as one scroll story (CLAUDE.md section 12). The behaviour is
 * in globals.css ("Home: one scroll story"); this file only lays it out:
 *
 *  - each section names its own view timeline (--story-N) and knows the next
 *    one's, so the next section sliding in can fade the outgoing one to its
 *    colour (the shade) and shrink it back slightly (the recede);
 *  - one sun-yellow line (the spine) runs down the left edge from the end of
 *    the first section to the last, the shared element that links them;
 *  - StoryMarker puts a bead on that line beside a section's label.
 *
 * Everything here is server-rendered markup; StoryPins is the only client
 * code (a few lines that measure section heights).
 */

/** A colour token for a section's background, e.g. '--color-canvas'. */
export type StoryColour =
  '--color-canvas' | '--color-canvas-raised' | '--color-sun' | '--color-forest' | '--color-ink';

export type StorySectionDef = {
  key: string;
  bg: StoryColour;
  /** 'div' for a section that already renders its own landmark (the hero carousel). */
  as?: 'section' | 'div';
  labelledBy?: string;
  id?: string;
  className?: string;
  content: ReactNode;
};

type Vars = CSSProperties & Record<`--${string}`, string | number | undefined>;

export const Story = ({
  sections,
  className,
}: {
  sections: StorySectionDef[];
  className?: string;
}) => {
  const names = sections.map((_, index) => `--story-${index}`);
  return (
    <div
      data-story=""
      className={cn('story relative', className)}
      style={{ '--story-names': names.join(', ') } as Vars}
    >
      {sections.map((section, index) => {
        const next = sections[index + 1];
        const Tag = section.as ?? 'section';
        return (
          <Tag
            key={section.key}
            id={section.id}
            data-story-section={section.key}
            aria-labelledby={section.labelledBy}
            className={cn('story-section', section.className)}
            style={
              {
                '--story-bg': `var(${section.bg})`,
                '--story-self': names[index],
                ...(next
                  ? { '--story-next': names[index + 1], '--story-next-bg': `var(${next.bg})` }
                  : {}),
              } as Vars
            }
          >
            {/* The last section has nothing sliding over it: no recede, no shade. */}
            <div className={next ? 'story-recede' : undefined}>{section.content}</div>
            {next ? <div aria-hidden className="story-shade" /> : null}
          </Tag>
        );
      })}
      <div aria-hidden className="story-spine">
        <div className="story-spine-track" />
        <div className="story-spine-fill" />
        <div className="story-spine-rail">
          <span className="story-spine-tip" />
        </div>
      </div>
      <StoryPins />
    </div>
  );
};

/** A bead on the spine beside a section's label; put it first in a `relative` box inside FRAME. */
export const StoryMarker = () => <span aria-hidden className="story-marker" />;

/** Props for an element that builds in with the scroll; `order` staggers it (0-3). */
export const scrub = (order = 0) =>
  ({
    'data-scrub': '',
    'data-reveal': '',
    style: { '--i': order } as Vars,
  }) as const;
