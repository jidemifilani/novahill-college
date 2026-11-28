import { ArrowRight } from 'lucide-react';

import { RevealGroup, RevealItem } from '@/components/motion/reveal';
import { SectionHeading } from '@/components/site/blocks';
import { IntentLink } from '@/components/site/intent-link';
import { buttonClasses } from '@/components/ui/button';
import { ServerImage } from '@/components/ui/server-image';
import { Section } from '@/components/ui/surface';
import { imageQuality } from '@/lib/low-data';
import { cn, formatDate } from '@/lib/utils';
import { listPublishedAlbums } from '@/server/gallery-service';

/**
 * "Life in pictures": the latest albums as a bento grid (the newest one
 * large), each opening its album. Hidden until the gallery has an album.
 */
export const HomeGallery = async ({
  lite,
  className,
  eyebrow = 'Gallery',
  title = 'Life in pictures',
}: {
  lite: boolean;
  className?: string;
  eyebrow?: string;
  title?: string;
}) => {
  const albums = (await listPublishedAlbums()).filter((album) => album.cover).slice(0, 5);
  if (albums.length === 0) return null;

  return (
    <Section labelledBy="pictures-heading" className={className}>
      <SectionHeading
        id="pictures-heading"
        eyebrow={eyebrow}
        title={title}
        action={
          <IntentLink href="/gallery" className={buttonClasses('secondary', 'sm')}>
            All albums <ArrowRight aria-hidden size={16} strokeWidth={1.75} />
          </IntentLink>
        }
      />
      <RevealGroup className="grid grid-flow-dense auto-rows-[11rem] gap-3 sm:auto-rows-[13rem] md:grid-cols-4">
        {albums.map((album, position) => (
          <RevealItem
            key={album.id}
            className={cn(position === 0 && 'md:col-span-2 md:row-span-2')}
          >
            <IntentLink
              href={`/gallery/${album.slug}`}
              className="group focus-visible:ring-accent relative block h-full overflow-hidden rounded-xl outline-none focus-visible:ring-2"
            >
              {album.cover ? (
                <ServerImage
                  src={`/files/${album.cover.fileId}`}
                  alt=""
                  fill
                  sizes={
                    position === 0
                      ? '(min-width: 768px) 50vw, 100vw'
                      : '(min-width: 768px) 25vw, 100vw'
                  }
                  quality={imageQuality(lite)}
                  className="ease-out-expo object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                />
              ) : null}
              <span className="bg-canvas/85 text-fg absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] rounded-lg px-3 py-1.5 text-sm leading-snug shadow-md">
                <span className="block font-semibold">{album.title}</span>
                <span className="text-muted text-xs">
                  {album.eventDate ? `${formatDate(album.eventDate)} · ` : ''}
                  {album.photoCount} photo{album.photoCount === 1 ? '' : 's'}
                </span>
              </span>
            </IntentLink>
          </RevealItem>
        ))}
      </RevealGroup>
    </Section>
  );
};
