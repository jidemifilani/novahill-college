import type { Metadata } from 'next';
import Link from 'next/link';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { buildImageLibrary } from '@/server/image-library';
import { getContentSettings } from '@/server/site-settings';

import { SettingsEditor } from './settings-editor';

export const metadata: Metadata = { title: 'Content settings' };

/** Website -> Content settings: what the public site shows, and in what order. */
export default async function ContentSettingsPage() {
  const user = await requireStaffPermission('content.manage');
  const [settings, library] = await Promise.all([
    getContentSettings(),
    buildImageLibrary(actorFromUser(user)),
  ]);
  return (
    <>
      <AdminPageHeader
        title="Content settings"
        description="Who the site is for, the announcement bar, the home page's sections, the menu, social media links and link previews."
        actions={
          <Link href="/admin/content" className={buttonClasses('secondary', 'sm')}>
            Website pages
          </Link>
        }
      />
      <SettingsEditor
        initial={settings}
        library={library.filter((image) => image.group === 'media')}
      />
    </>
  );
}
