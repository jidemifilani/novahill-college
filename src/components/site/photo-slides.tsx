import type { ReactNode } from 'react';

import { ServerImage } from '@/components/ui/server-image';
import { imageQuality } from '@/lib/low-data';
import { cn } from '@/lib/utils';
import type { ResolvedImage } from '@/server/site-content';

import type { Slide } from './photo-slider';

/**
 * Turns slideshow content from the website editor into slides. The images
 * are rendered here, on the server (ServerImage), so they add nothing to the
 * page's JavaScript; the slider only decides which ones are in the page.
 * A slide whose picture has gone missing is skipped rather than shown broken.
 */
export const slidesFromContent = (
  items: readonly { image: string; caption: string }[],
  images: Map<string, ResolvedImage>,
  { sizes, lite, priority = false }: { sizes: string; lite: boolean; priority?: boolean },
): Slide[] =>
  items.flatMap((item, position) => {
    const picture = images.get(item.image);
    if (!picture) return [];
    return [
      {
        id: `${position}-${item.image}`,
        caption: item.caption,
        credit: picture.credit ?? '',
        media: (
          <ServerImage
            src={picture.src}
            alt={picture.alt}
            fill
            sizes={sizes}
            quality={imageQuality(lite)}
            eager={priority && position === 0}
            className="object-cover"
            style={{ objectPosition: picture.focus }}
          />
        ),
      },
    ];
  });

/** The top of a page: its words, with a picture beside them when one is chosen. */
export const IntroWithPhoto = ({
  image,
  lite,
  children,
}: {
  image: ResolvedImage | undefined;
  lite: boolean;
  children: ReactNode;
}) => (
  <div className={cn('mb-10 grid gap-8', image && 'lg:grid-cols-[1.2fr_1fr] lg:items-center')}>
    {children}
    <ContentPhoto
      image={image}
      sizes="(min-width: 1024px) 42vw, 100vw"
      lite={lite}
      eager
      className="rise-move aspect-[4/3]"
    />
  </div>
);

/** One captioned picture in a rounded frame, with its credit when it has one. */
export const ContentPhoto = ({
  image,
  caption,
  sizes,
  lite,
  eager = false,
  className,
}: {
  image: ResolvedImage | undefined;
  caption?: string;
  sizes: string;
  lite: boolean;
  eager?: boolean;
  className?: string;
}) => {
  if (!image) return null;
  const hasCaption = Boolean(caption) || Boolean(image.credit);
  return (
    <figure className={cn('bg-surface relative overflow-hidden rounded-xl', className)}>
      <ServerImage
        src={image.src}
        alt={image.alt}
        width={image.width}
        height={image.height}
        sizes={sizes}
        quality={imageQuality(lite)}
        eager={eager}
        className="h-full w-full object-cover"
        style={{ objectPosition: image.focus }}
      />
      {hasCaption ? (
        <figcaption className="bg-canvas/85 text-fg absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] rounded-lg px-3 py-1.5 text-xs leading-snug shadow-md">
          {caption ? <span className="block font-semibold">{caption}</span> : null}
          {image.credit ? <span className="text-muted">{image.credit}</span> : null}
        </figcaption>
      ) : null}
    </figure>
  );
};
