import type { Metadata } from 'next';
import { Images } from 'lucide-react';

import { HoverSheen } from '@/components/motion/hover-sheen';
import { IntentLink } from '@/components/site/intent-link';
import { IntroWithPhoto } from '@/components/site/photo-slides';
import { EmptyState } from '@/components/ui/feedback';
import { ServerImage } from '@/components/ui/server-image';
import { Card, Eyebrow, Section } from '@/components/ui/surface';
import { imageQuality } from '@/lib/low-data';
import { formatDateLong } from '@/lib/utils';
import { listPublishedAlbums } from '@/server/gallery-service';
import { getPageContent, resolveImages } from '@/server/site-content';
import { isLiteRequest } from '@/server/low-data';

export const metadata: Metadata = {
  title: 'Gallery',
  description: 'Photos from school life: sports, celebrations, trips and the classroom.',
};

export default async function GalleryPage() {
  const [albums, lite, page] = await Promise.all([
    listPublishedAlbums(),
    isLiteRequest(),
    getPageContent('gallery'),
  ]);
  const images = await resolveImages(page);
  return (
    <Section className="pt-14 pb-16 sm:pt-20">
      <IntroWithPhoto image={images.get(page.intro.photo)} lite={lite}>
        <div className="rise-in flex max-w-3xl flex-col gap-4">
          {page.intro.eyebrow ? <Eyebrow>{page.intro.eyebrow}</Eyebrow> : null}
          <h1 className="text-headline text-fg">{page.intro.title}</h1>
          <p className="text-muted text-lg">{page.intro.body}</p>
        </div>
      </IntroWithPhoto>
      {albums.length === 0 ? (
        <Card>
          <EmptyState icon={Images} title="No albums yet">
            Photos from our next event will appear here.
          </EmptyState>
        </Card>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {albums.map((album) => (
            <li key={album.id}>
              <IntentLink
                href={`/gallery/${album.slug}`}
                className="group focus-visible:ring-accent block h-full rounded-xl outline-none focus-visible:ring-2"
              >
                <Card
                  padded={false}
                  className="press group-hover:border-line-strong relative isolate flex h-full flex-col gap-3 overflow-hidden transition-colors"
                >
                  <HoverSheen />
                  {album.cover ? (
                    <ServerImage
                      src={`/files/${album.cover.fileId}`}
                      alt={album.cover.altText}
                      width={album.cover.width}
                      height={album.cover.height}
                      sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                      quality={imageQuality(lite)}
                      className="aspect-[16/10] w-full object-cover"
                    />
                  ) : null}
                  <div className="flex flex-col gap-1 px-5 pb-5">
                    <h2 className="text-fg text-lg font-semibold">{album.title}</h2>
                    <p className="text-muted text-sm">
                      {album.eventDate ? `${formatDateLong(album.eventDate)} · ` : ''}
                      {album.photoCount} photo{album.photoCount === 1 ? '' : 's'}
                    </p>
                  </div>
                </Card>
              </IntentLink>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
