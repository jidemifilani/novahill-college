import type { Metadata } from 'next';

import { AdminPageHeader } from '@/components/admin/page-header';
import { requireStaffPermission } from '@/lib/auth/guards';

import { AlbumForm } from '../album-form';

export const metadata: Metadata = { title: 'New album' };

export default async function NewAlbumPage() {
  await requireStaffPermission('gallery.manage');
  return (
    <>
      <AdminPageHeader back={{ href: '/admin/gallery', label: 'Gallery' }} title="New album" />
      <AlbumForm defaults={{ title: '', description: '', eventDate: '', isPublished: false }} />
    </>
  );
}
