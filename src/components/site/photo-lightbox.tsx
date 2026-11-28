'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { LightboxPhoto } from './lightbox-stage';

// The viewer's inside (and Motion with it) loads on first open, pre-warmed
// when a thumbnail is hovered or focused.
const loadStage = () => import('./lightbox-stage').then((module) => module.LightboxStage);
const LightboxStage = dynamic(loadStage, { ssr: false });

/**
 * Album grid with a pop-out viewer. The native <dialog> gives focus trapping,
 * Escape to close and focus return for free; arrow keys move between photos.
 * Each photo also has its own #photo-n link, so a shared link opens the photo.
 */
export const PhotoLightbox = ({
  photos,
  albumTitle,
  quality,
}: {
  photos: LightboxPhoto[];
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
              onPointerEnter={() => void loadStage()}
              onFocus={() => void loadStage()}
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
        {current && index !== null ? (
          <LightboxStage
            photo={current}
            position={index + 1}
            total={photos.length}
            direction={view?.direction ?? 0}
            quality={quality}
            onStep={step}
            onClose={close}
          />
        ) : null}
      </dialog>
    </>
  );
};
