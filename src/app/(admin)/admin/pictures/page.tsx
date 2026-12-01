import type { Metadata } from 'next';
import Link from 'next/link';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { CONTENT_PAGE_KEYS, CONTENT_PAGES } from '@/lib/content/pages';
import { pictureSlots } from '@/lib/content/picture-slots';
import { buildImageLibrary } from '@/server/image-library';
import { getPageContentForEdit } from '@/server/site-content';

import { PictureBoard } from './picture-board';

export const metadata: Metadata = { title: 'Site pictures' };

/** Website -> Site pictures: every picture on the public pages, changed in one click. */
export default async function SitePicturesPage() {
  const user = await requireStaffPermission('content.manage');
  const actor = actorFromUser(user);
  const [library, pages] = await Promise.all([
    buildImageLibrary(actor),
    Promise.all(
      CONTENT_PAGE_KEYS.map(async (key) => {
        const { content } = await getPageContentForEdit(actor, key);
        const { title, path } = CONTENT_PAGES[key];
        return {
          key,
          title,
          path,
          slots: pictureSlots(CONTENT_PAGES[key], content as Record<string, unknown>),
        };
      }),
    ),
  ]);
  return (
    <>
      <AdminPageHeader
        title="Site pictures"
        description="Every picture on the public pages. Change one and it is saved straight away. News covers are on each story, event photos are under Gallery, and the logo is under Site theme."
        actions={
          <Link href="/admin/media" className={buttonClasses('secondary', 'sm')}>
            Media library
          </Link>
        }
      />
      <PictureBoard pages={pages.filter((page) => page.slots.length > 0)} library={library} />
    </>
  );
}
