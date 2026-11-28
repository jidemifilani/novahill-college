'use client';

import { ChevronLeft, ChevronRight, Pause, Play, X } from 'lucide-react';
import { AnimatePresence, type Variants } from 'motion/react';
import * as m from 'motion/react-m';
import Image from 'next/image';
import { useEffect, useState } from 'react';

import { FullMotion } from '@/components/motion/full-motion';
import { DURATION, EASE_OUT_EXPO, SPRING_SNAP, shouldCommitSwipe } from '@/lib/motion';

export type LightboxPhoto = {
  id: string;
  fileId: string;
  altText: string;
  caption: string | null;
  credit: string | null;
  width: number;
  height: number;
};

/**
 * The inside of the photo viewer, loaded the first time the viewer opens
 * (pre-warmed when a thumbnail is hovered or focused), so Motion is not part
 * of the album page's first download.
 *
 * Motion: a swipe follows the finger and commits on a flick or an 80 px drag
 * (spring snap-back otherwise), and each photo slides in from the side it
 * came from. Buttons and arrow keys do the same, so swiping is never the
 * only way. Reduced motion leaves a plain crossfade.
 *
 * Slideshow: Play advances every 4.5 s until paused or closed. The visitor
 * starts it, so it runs under reduced motion too (as a crossfade).
 */

const SLIDESHOW_MS = 4500;

const slide: Variants = {
  enter: (direction: number) => ({ x: direction * 80, opacity: 0 }),
  center: {
    x: 0,
    opacity: 1,
    transition: { x: SPRING_SNAP, opacity: { duration: DURATION.state, ease: EASE_OUT_EXPO } },
  },
  exit: (direction: number) => ({
    x: direction * -80,
    opacity: 0,
    transition: { duration: DURATION.press, ease: EASE_OUT_EXPO },
  }),
};

const controlClasses =
  'inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none';

export const LightboxStage = ({
  photo,
  position,
  total,
  direction,
  quality,
  onStep,
  onClose,
}: {
  photo: LightboxPhoto;
  position: number;
  total: number;
  direction: number;
  quality: number;
  onStep: (delta: number) => void;
  onClose: () => void;
}) => {
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing || total < 2) return;
    const timer = window.setTimeout(() => onStep(1), SLIDESHOW_MS);
    return () => window.clearTimeout(timer);
  }, [playing, photo.id, total, onStep]);

  return (
    <FullMotion>
      <m.figure
        className="flex flex-col items-center gap-3"
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: DURATION.view, ease: EASE_OUT_EXPO }}
      >
        <div className="relative flex w-full items-center justify-center overflow-hidden">
          <AnimatePresence initial={false} custom={direction} mode="popLayout">
            <m.div
              key={photo.id}
              custom={direction}
              variants={slide}
              initial="enter"
              animate="center"
              exit="exit"
              drag={total > 1 ? 'x' : false}
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.7}
              onDragEnd={(_, info) => {
                const next = shouldCommitSwipe(info.offset.x, info.velocity.x);
                if (next !== 0) onStep(next);
              }}
              className="flex cursor-grab items-center justify-center active:cursor-grabbing"
            >
              <Image
                src={`/files/${photo.fileId}`}
                alt={photo.altText}
                width={photo.width}
                height={photo.height}
                sizes="96vw"
                quality={quality}
                draggable={false}
                className="max-h-[78dvh] w-auto rounded-lg object-contain select-none"
                priority
              />
            </m.div>
          </AnimatePresence>
        </div>
        <figcaption className="flex w-full flex-wrap items-center justify-between gap-3 px-1 text-sm text-white">
          <span>
            <span className="tabular-nums">
              {position} / {total}
            </span>
            {photo.caption ? <span className="ml-3">{photo.caption}</span> : null}
            {photo.credit ? (
              <span className="block text-xs text-white/75">{photo.credit}</span>
            ) : null}
          </span>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={() => onStep(-1)}
              className={controlClasses}
              aria-label="Previous photo"
            >
              <ChevronLeft aria-hidden size={24} strokeWidth={1.75} />
            </button>
            {total > 1 ? (
              <button
                type="button"
                onClick={() => setPlaying((value) => !value)}
                className={controlClasses}
                aria-label={playing ? 'Pause slideshow' : 'Play slideshow'}
                aria-pressed={playing}
              >
                {playing ? (
                  <Pause aria-hidden size={24} strokeWidth={1.75} />
                ) : (
                  <Play aria-hidden size={24} strokeWidth={1.75} />
                )}
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onStep(1)}
              className={controlClasses}
              aria-label="Next photo"
            >
              <ChevronRight aria-hidden size={24} strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className={controlClasses}
              aria-label="Close photo viewer"
            >
              <X aria-hidden size={24} strokeWidth={1.75} />
            </button>
          </span>
        </figcaption>
      </m.figure>
    </FullMotion>
  );
};
