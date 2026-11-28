import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

import { PhotoLightbox } from '@/components/site/photo-lightbox';
import { Eyebrow, Section } from '@/components/ui/surface';
import { imageQuality } from '@/lib/low-data';
import { formatDateLong } from '@/lib/utils';
import { getPublishedAlbum } from '@/server/gallery-service';
import { isLiteRequest } from '@/server/low-data';

type Params = { params: Promise<{ slug: string }> };

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => {
  const album = await getPublishedAlbum((await params).slug);
  return album
    ? { title: album.title, description: album.description ?? `Photos: ${album.title}` }
    : { title: 'Album not found' };
};

export default async function AlbumPage({ params }: Params) {
  const [album, lite] = await Promise.all([
    getPublishedAlbum((await params).slug),
    isLiteRequest(),
  ]);
  if (!album) notFound();
  return (
    <Section className="pt-14 pb-16 sm:pt-20">
      <Link
        href="/gallery"
        transitionTypes={['nav-back']}
        className="text-muted hover:text-fg inline-flex min-h-11 items-center gap-1.5 text-sm font-medium"
      >
        <ArrowLeft aria-hidden size={16} strokeWidth={1.75} /> All albums
      </Link>
      <div className="mt-4 mb-8 flex max-w-3xl flex-col gap-3">
        <Eyebrow>{album.eventDate ? formatDateLong(album.eventDate) : 'Gallery'}</Eyebrow>
        <h1 className="text-headline text-fg">{album.title}</h1>
        {album.description ? <p className="text-muted text-lg">{album.description}</p> : null}
      </div>
      <PhotoLightbox
        albumTitle={album.title}
        quality={imageQuality(lite)}
        photos={album.photos.map(({ id, fileId, altText, caption, credit, width, height }) => ({
          id,
          fileId,
          altText,
          caption,
          credit,
          width,
          height,
        }))}
      />
    </Section>
  );
}
