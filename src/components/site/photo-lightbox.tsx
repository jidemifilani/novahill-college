'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { AnimatePresence, type Variants } from 'motion/react';
import * as m from 'motion/react-m';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';

import { FullMotion } from '@/components/motion/full-motion';
import { DURATION, EASE_OUT_EXPO, SPRING_SNAP, shouldCommitSwipe } from '@/lib/motion';

type Photo = {
  id: string;
  fileId: string;
  altText: string;
  caption: string | null;
  width: number;
  height: number;
};

/**
 * Album grid with a pop-out viewer. The native <dialog> gives focus trapping,
 * Escape to close and focus return for free; arrow keys move between photos.
 * Each photo also has its own #photo-n link, so a shared link opens the photo.
 *
 * Motion: a swipe follows the finger and commits on a flick or an 80 px drag
 * (spring snap-back otherwise), and each photo slides in from the side it
 * came from. Buttons and arrow keys do the same, so swiping is never the
 * only way. Reduced motion leaves a plain crossfade.
 */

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
export const PhotoLightbox = ({
  photos,
  albumTitle,
  quality,
}: {
  photos: Photo[];
  albumTitle: string;
  quality: number;
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [view, setView] = useState<{ index: number; direction: number } | null>(null);
  const index = view?.index ?? null;
  const current = index === null ? null : photos[index];

  const open = useCallback((next: number, from?: HTMLElement) => {
    opener.current = from ?? null;
    setView({ index: next, direction: 0 });
    if (!dialog.current?.open) dialog.current?.showModal();
    history.replaceState(null, '', `#photo-${next + 1}`);
  }, []);

  const close = useCallback(() => {
    dialog.current?.close();
  }, []);

  const step = useCallback(
    (delta: number) =>
      setView((value) =>
        value === null
          ? value
          : { index: (value.index + delta + photos.length) % photos.length, direction: delta },
      ),
    [photos.length],
  );

  useEffect(() => {
    // A shared link (#photo-3) opens that photo, on arrival or when the hash changes.
    const fromHash = () => {
      const match = /^#photo-(\d+)$/.exec(window.location.hash);
      const wanted = match ? Number(match[1]) - 1 : -1;
      if (wanted >= 0 && wanted < photos.length) requestAnimationFrame(() => open(wanted));
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => window.removeEventListener('hashchange', fromHash);
  }, [open, photos.length]);

  useEffect(() => {
    if (index !== null) history.replaceState(null, '', `#photo-${index + 1}`);
  }, [index]);

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((photo, position) => (
          <li key={photo.id}>
            <button
              type="button"
              onClick={(event) => open(position, event.currentTarget)}
              className="press focus-visible:ring-accent group block w-full overflow-hidden rounded-lg outline-none focus-visible:ring-2"
              aria-label={`Open photo ${position + 1} of ${photos.length}: ${photo.altText}`}
            >
              <Image
                src={`/files/${photo.fileId}`}
                alt=""
                width={photo.width}
                height={photo.height}
                sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
                quality={quality}
                className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </button>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-label={`${albumTitle} photo viewer`}
        onClose={() => {
          setView(null);
          history.replaceState(null, '', window.location.pathname);
          opener.current?.focus();
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') step(1);
          if (event.key === 'ArrowLeft') step(-1);
        }}
        onClick={(event) => {
          // A click on the backdrop (the dialog itself, not its content) closes it.
          if (event.target === dialog.current) close();
        }}
        className="m-auto max-h-[92dvh] w-[min(96vw,80rem)] bg-transparent p-0 outline-none backdrop:bg-black/85"
      >
        <FullMotion>
          {current ? (
            <m.figure
              className="flex flex-col items-center gap-3"
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: DURATION.view, ease: EASE_OUT_EXPO }}
            >
              <div className="relative flex w-full items-center justify-center overflow-hidden">
                <AnimatePresence initial={false} custom={view?.direction ?? 0} mode="popLayout">
                  <m.div
                    key={current.id}
                    custom={view?.direction ?? 0}
                    variants={slide}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    drag={photos.length > 1 ? 'x' : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.7}
                    onDragEnd={(_, info) => {
                      const direction = shouldCommitSwipe(info.offset.x, info.velocity.x);
                      if (direction !== 0) step(direction);
                    }}
                    className="flex cursor-grab items-center justify-center active:cursor-grabbing"
                  >
                    <Image
                      src={`/files/${current.fileId}`}
                      alt={current.altText}
                      width={current.width}
                      height={current.height}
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
                    {(index ?? 0) + 1} / {photos.length}
                  </span>
                  {current.caption ? <span className="ml-3">{current.caption}</span> : null}
                </span>
                <span className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => step(-1)}
                    className="inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft aria-hidden size={24} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => step(1)}
                    className="inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                    aria-label="Next photo"
                  >
                    <ChevronRight aria-hidden size={24} strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={close}
                    className="inline-flex size-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none"
                    aria-label="Close photo viewer"
                  >
                    <X aria-hidden size={24} strokeWidth={1.75} />
                  </button>
                </span>
              </figcaption>
            </m.figure>
          ) : null}
        </FullMotion>
      </dialog>
    </>
  );
};
