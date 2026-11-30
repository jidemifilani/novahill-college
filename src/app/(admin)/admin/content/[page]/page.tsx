import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { ContentEditor } from '@/components/admin/content/content-editor';
import { AdminPageHeader } from '@/components/admin/page-header';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { DEFAULT_CONTENT } from '@/lib/content/defaults';
import { TOKENS } from '@/lib/content/fields';
import { CONTENT_PAGES, isContentPageKey } from '@/lib/content/pages';
import { formatDateTime } from '@/lib/utils';
import { buildImageLibrary } from '@/server/image-library';
import { getPageContentForEdit } from '@/server/site-content';

type Params = { params: Promise<{ page: string }> };

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => {
  const { page } = await params;
  return {
    title: isContentPageKey(page) ? `Edit: ${CONTENT_PAGES[page].title}` : 'Page not found',
  };
};

export default async function EditWebsitePage({ params }: Params) {
  const user = await requireStaffPermission('content.manage');
  const { page } = await params;
  if (!isContentPageKey(page)) notFound();
  const actor = actorFromUser(user);
  const [{ content, savedAt }, library] = await Promise.all([
    getPageContentForEdit(actor, page),
    buildImageLibrary(actor),
  ]);
  const definition = CONTENT_PAGES[page];

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/content', label: 'Website pages' }}
        title={definition.title}
        description={
          <>
            {definition.description}{' '}
            {savedAt ? `Last saved ${formatDateTime(savedAt)}.` : 'Showing the original text.'}
            <span className="mt-2 block text-sm">
              Placeholders fill themselves in:{' '}
              {Object.entries(TOKENS)
                .map(([token, meaning]) => `{${token}} = ${meaning}`)
                .join(' · ')}
              .
            </span>
          </>
        }
      />
      <ContentEditor
        pageKey={page}
        definition={definition}
        initial={content as Record<string, unknown>}
        defaults={DEFAULT_CONTENT[page] as Record<string, unknown>}
        library={library}
      />
    </>
  );
}
