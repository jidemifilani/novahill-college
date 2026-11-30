import { SectionHeading } from '@/components/site/blocks';
import { ServerImage } from '@/components/ui/server-image';
import { Section } from '@/components/ui/surface';
import { photo } from '@/content/photos';
import { youtubeId } from '@/lib/youtube';
import { getOperations } from '@/server/operations-service';

import { VideoTour } from './video-tour';

/** The campus tour section; hidden until the school adds a video in settings. */
export const CampusTour = async ({ className }: { className?: string }) => {
  const videoId = youtubeId((await getOperations()).tourVideoUrl);
  if (!videoId) return null;
  return (
    <Section labelledBy="tour-heading" className={className}>
      <SectionHeading id="tour-heading" eyebrow="Visit from anywhere" title="Take the campus tour">
        Classrooms, laboratories, the sports field and the boarding houses, for families who cannot
        visit yet.
      </SectionHeading>
      <div className="max-w-4xl">
        <VideoTour
          videoId={videoId}
          title="Campus tour"
          poster={
            <ServerImage
              src={photo('campus-buildings').image}
              alt=""
              fill
              sizes="(min-width: 896px) 56rem, 100vw"
              className="object-cover"
            />
          }
        />
      </div>
    </Section>
  );
};
