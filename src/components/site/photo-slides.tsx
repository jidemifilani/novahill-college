import { creditLine, photo, type PhotoKey } from '@/content/photos';
import { ServerImage } from '@/components/ui/server-image';
import { imageQuality } from '@/lib/low-data';
import { cn } from '@/lib/utils';

import type { Slide } from './photo-slider';

/**
 * Builds slideshow slides from the photo catalogue. The <Image> elements are
 * rendered here, on the server, so next/image adds nothing to the page's
 * JavaScript; the slider only decides which ones are in the page.
 */
export const buildSlides = (
  items: { key: PhotoKey; caption: string }[],
  { sizes, lite, priority = false }: { sizes: string; lite: boolean; priority?: boolean },
): Slide[] =>
  items.map(({ key, caption }, position) => {
    const { image, alt } = photo(key);
    return {
      id: key,
      caption,
      credit: creditLine(key),
      media: (
        <ServerImage
          src={image}
          alt={alt}
          fill
          sizes={sizes}
          quality={imageQuality(lite)}
          eager={priority && position === 0}
          className="object-cover"
        />
      ),
    };
  });

/** One captioned photo in a rounded frame, with its credit. */
export const PhotoFrame = ({
  photoKey,
  caption,
  sizes,
  lite,
  priority = false,
  className,
}: {
  photoKey: PhotoKey;
  caption?: string;
  sizes: string;
  lite: boolean;
  priority?: boolean;
  className?: string;
}) => {
  const { image, alt } = photo(photoKey);
  return (
    <figure className={cn('bg-surface relative overflow-hidden rounded-xl', className)}>
      <ServerImage
        src={image}
        alt={alt}
        sizes={sizes}
        quality={imageQuality(lite)}
        eager={priority}
        className="h-full w-full object-cover"
      />
      <figcaption className="bg-canvas/85 text-fg absolute bottom-3 left-3 max-w-[calc(100%-1.5rem)] rounded-lg px-3 py-1.5 text-xs leading-snug shadow-md">
        {caption ? <span className="block font-semibold">{caption}</span> : null}
        <span className="text-muted">{creditLine(photoKey)}</span>
      </figcaption>
    </figure>
  );
};
