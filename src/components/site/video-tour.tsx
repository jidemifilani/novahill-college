'use client';

import { Play } from 'lucide-react';
import { useState } from 'react';

import { HoloArt } from '@/components/ui/holo-art';

/**
 * Click-to-play facade (recommendation 50). Nothing loads from YouTube until
 * the visitor asks for it: no tracking before consent, and no megabytes of
 * player script for families on limited data. The privacy-enhanced
 * youtube-nocookie.com domain is used when it does load.
 */
export const VideoTour = ({ videoId, title }: { videoId: string; title: string }) => {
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
          <HoloArt seed={videoId} className="absolute inset-0 size-full opacity-70" />
          <span className="bg-accent text-on-accent relative inline-flex size-16 items-center justify-center rounded-full shadow-lg transition-transform duration-150 group-hover:scale-105">
            <Play aria-hidden size={24} strokeWidth={1.75} className="translate-x-0.5" />
          </span>
          <span className="glass-strong text-fg relative rounded-full px-4 py-2 text-sm font-semibold">
            Play: {title}
          </span>
          <span className="text-muted relative text-xs">Plays from YouTube</span>
        </button>
      )}
    </div>
  );
};
