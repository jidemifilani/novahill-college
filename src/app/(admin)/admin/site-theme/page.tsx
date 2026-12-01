import type { Metadata } from 'next';
import { ExternalLink } from 'lucide-react';

import { thumbnailUrl } from '@/components/admin/content/thumbnail';
import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { photo } from '@/content/photos';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { can } from '@/lib/rbac/guard';
import { buildImageLibrary } from '@/server/image-library';
import { getSchoolProfile } from '@/server/settings-service';
import { getSiteTheme } from '@/server/site-settings';

import { ThemeEditor } from './theme-editor';

export const metadata: Metadata = { title: 'Site theme' };

/** Website -> Site theme: colours, logo, fonts, shape, light or dark, and motion. */
export default async function SiteThemePage() {
  const user = await requireStaffPermission('theme.manage');
  const [theme, library, school] = await Promise.all([
    getSiteTheme(),
    buildImageLibrary(actorFromUser(user)),
    getSchoolProfile(),
  ]);
  return (
    <>
      <AdminPageHeader
        title="Site theme"
        description="How the website, the portals and this staff area look."
        actions={
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses('secondary', 'sm')}
          >
            <ExternalLink aria-hidden size={16} strokeWidth={1.75} /> View the site
          </a>
        }
      />
      <ThemeEditor
        initial={theme}
        library={library.filter((image) => image.group === 'media')}
        canUpload={can(user, 'content.manage')}
        schoolName={school.schoolName}
        motto={school.motto}
        photo={thumbnailUrl(photo('sports-senior-100m').image.src, 828)}
      />
    </>
  );
}
