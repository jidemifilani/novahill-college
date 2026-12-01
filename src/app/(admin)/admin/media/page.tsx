import type { Metadata } from 'next';
import Link from 'next/link';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import type { PictureEdits } from '@/lib/picture-edit';
import { listMedia } from '@/server/media-service';

import { MediaLibrary } from './media-library';

export const metadata: Metadata = { title: 'Media library' };

export default async function MediaLibraryPage() {
  const user = await requireStaffPermission('content.manage');
  const items = await listMedia(actorFromUser(user));
  return (
    <>
      <AdminPageHeader
        title="Media library"
        description="Pictures for the website's slideshows and pages. Every picture is resized and stripped of location data, and needs a description for screen readers. Event photos belong in the Gallery instead."
        actions={
          <>
            <Link href="/admin/pictures" className={buttonClasses('secondary', 'sm')}>
              Site pictures
            </Link>
            <Link href="/admin/content" className={buttonClasses('secondary', 'sm')}>
              Website pages
            </Link>
          </>
        }
      />
      <MediaLibrary
        items={items.map((item) => ({
          id: item.id,
          src: `/files/${item.fileId}`,
          altText: item.altText,
          credit: item.credit,
          focus: `${item.focusX}% ${item.focusY}%`,
          editable: {
            id: item.id,
            alt: item.altText,
            originalSrc: `/files/${item.originalFileId ?? item.fileId}`,
            edits: item.edits as Partial<PictureEdits> | null,
            focusX: item.focusX,
            focusY: item.focusY,
          },
        }))}
      />
    </>
  );
}
