'use client';

import { Play } from 'lucide-react';
import { useState, type ReactNode } from 'react';

/**
 * Click-to-play facade (recommendation 50). Nothing loads from YouTube until
 * the visitor asks for it: no tracking before consent, and no megabytes of
 * player script for families on limited data. The privacy-enhanced
 * youtube-nocookie.com domain is used when it does load. The poster is a
 * school photo rendered on the server and passed in.
 */
export const VideoTour = ({
  videoId,
  title,
  poster,
}: {
  videoId: string;
  title: string;
  poster: ReactNode;
}) => {
  const [playing, setPlaying] = useState(false);

  return (
    <div className="glass relative aspect-video w-full overflow-hidden rounded-xl">
      {playing ? (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0&modestbranding=1`}
          title={title}
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 size-full border-0"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlaying(true)}
          className="group focus-visible:ring-accent absolute inset-0 flex size-full flex-col items-center justify-center gap-4 outline-none focus-visible:ring-2 focus-visible:ring-inset"
        >
          <span aria-hidden className="absolute inset-0">
            {poster}
          </span>
          <span aria-hidden className="bg-ink/45 absolute inset-0" />
          <span className="bg-accent text-on-accent relative inline-flex size-16 items-center justify-center rounded-full shadow-lg transition-transform duration-150 group-hover:scale-105">
            <Play aria-hidden size={24} strokeWidth={1.75} className="translate-x-0.5" />
          </span>
          <span className="bg-paper text-ink relative rounded-full px-4 py-2 text-sm font-semibold">
            Play: {title}
          </span>
          <span className="bg-paper/90 text-ink relative rounded-full px-3 py-1 text-xs">
            Plays from YouTube
          </span>
        </button>
      )}
    </div>
  );
};
