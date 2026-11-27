import type { Metadata } from 'next';
import Link from 'next/link';
import { Images, Plus } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatDate } from '@/lib/utils';
import { listAlbums } from '@/server/gallery-service';

export const metadata: Metadata = { title: 'Gallery' };

export default async function AdminGalleryPage() {
  const user = await requireStaffPermission('gallery.manage');
  const albums = await listAlbums(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        title="Gallery"
        description="Photo albums on the public website. Only upload photos of children whose parents agreed to it."
        actions={
          <Link href="/admin/gallery/new" className={buttonClasses('primary', 'sm')}>
            <Plus aria-hidden size={16} strokeWidth={1.75} /> New album
          </Link>
        }
      />
      {albums.length === 0 ? (
        <Card>
          <EmptyState icon={Images} title="No albums yet">
            Create an album for your next event, then add its photos.
          </EmptyState>
        </Card>
      ) : (
        <Table caption="Photo albums">
          <thead>
            <tr>
              <Th>Album</Th>
              <Th>Event date</Th>
              <Th>Photos</Th>
              <Th>Visibility</Th>
            </tr>
          </thead>
          <tbody>
            {albums.map((album) => (
              <Tr key={album.id}>
                <Td>
                  <Link
                    href={`/admin/gallery/${album.id}`}
                    className="text-accent-text underline-offset-2 hover:underline"
                  >
                    {album.title}
                  </Link>
                </Td>
                <Td className="text-muted">{album.eventDate ? formatDate(album.eventDate) : '—'}</Td>
                <Td className="text-muted tabular-nums">{album._count.photos}</Td>
                <Td>
                  {album.isPublished ? (
                    <Badge tone="success">Public</Badge>
                  ) : (
                    <Badge tone="neutral">Hidden</Badge>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </>
  );
}
