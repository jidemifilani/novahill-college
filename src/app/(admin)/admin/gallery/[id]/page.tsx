import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ExternalLink, Images } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { AnimatedItem, AnimatedList } from '@/components/motion/animated-list';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Card } from '@/components/ui/surface';
import { NotFoundError } from '@/lib/api/errors';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { isUuid } from '@/lib/ids';
import { getAlbum } from '@/server/gallery-service';

import { AlbumForm } from '../album-form';
import { PhotoCard } from './photo-card';
import { PhotoUploader } from './photo-uploader';

export const metadata: Metadata = { title: 'Edit album' };

export default async function EditAlbumPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaffPermission('gallery.manage');
  const { id } = await params;
  if (!isUuid(id)) notFound();
  let album;
  try {
    album = await getAlbum(actorFromUser(user), id);
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/gallery', label: 'Gallery' }}
        title={album.title}
        description={`${album.photos.length} photo${album.photos.length === 1 ? '' : 's'}`}
        actions={
          <>
            {album.isPublished ? (
              <Link href={`/gallery/${album.slug}`} className={buttonClasses('secondary', 'sm')} target="_blank">
                <ExternalLink aria-hidden size={16} strokeWidth={1.75} /> View on website
              </Link>
            ) : null}
            <ApiAction
              endpoint={`/api/admin/gallery/${album.id}`}
              method="DELETE"
              success="Album deleted"
              redirectTo="/admin/gallery"
              variant="ghost"
              confirm={{
                title: 'Delete this album?',
                description: 'The album and all its photos are removed from the website for good.',
                confirmLabel: 'Delete album',
                tone: 'danger',
              }}
            >
              Delete album
            </ApiAction>
          </>
        }
      />
      <div className="flex flex-col gap-8">
        <AlbumForm
          albumId={album.id}
          defaults={{
            title: album.title,
            description: album.description ?? '',
            eventDate: album.eventDate ? album.eventDate.toISOString().slice(0, 10) : '',
            isPublished: album.isPublished,
          }}
        />
        <div className="max-w-3xl">
          <PhotoUploader albumId={album.id} />
        </div>
        <section aria-labelledby="album-photos" className="flex flex-col gap-4">
          <h2 id="album-photos" className="text-fg text-title font-semibold">
            Photos
          </h2>
          {album.photos.length === 0 ? (
            <Card>
              <EmptyState icon={Images} title="No photos in this album yet">
                Add photos above. The first one becomes the cover; you can change it later.
              </EmptyState>
            </Card>
          ) : (
            <AnimatedList className="relative grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {album.photos.map((photo, index) => (
                <AnimatedItem key={photo.id}>
                  <PhotoCard
                    photo={{
                      id: photo.id,
                      fileId: photo.fileId,
                      altText: photo.altText,
                      caption: photo.caption,
                      credit: photo.credit,
                      width: photo.width,
                      height: photo.height,
                    }}
                    position={index + 1}
                    isCover={album.coverPhotoId === photo.id}
                  />
                </AnimatedItem>
              ))}
            </AnimatedList>
          )}
        </section>
      </div>
    </>
  );
}
