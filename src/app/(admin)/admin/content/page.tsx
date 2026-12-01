import type { Metadata } from 'next';
import Link from 'next/link';
import { ExternalLink, FilePenLine } from 'lucide-react';

import { thumbnailUrl } from '@/components/admin/content/thumbnail';
import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { CONTENT_PAGE_KEYS, CONTENT_PAGES } from '@/lib/content/pages';
import { pictureSlots } from '@/lib/content/picture-slots';
import { db } from '@/lib/db';
import { formatDateTime } from '@/lib/utils';
import { buildImageLibrary } from '@/server/image-library';
import { getPageContentForEdit } from '@/server/site-content';

export const metadata: Metadata = { title: 'Website pages' };

/** Website → Pages: every editable public page, with when it was last changed. */
export default async function WebsitePagesIndex() {
  const user = await requireStaffPermission('content.manage');
  const actor = actorFromUser(user);
  const library = new Map(
    (await buildImageLibrary(actor)).map((image) => [image.ref, image] as const),
  );
  const pictures = new Map(
    await Promise.all(
      CONTENT_PAGE_KEYS.map(async (key) => {
        const { content } = await getPageContentForEdit(actor, key);
        const used = pictureSlots(CONTENT_PAGES[key], content as Record<string, unknown>).flatMap(
          (slot) => library.get(slot.ref) ?? [],
        );
        return [key, used] as const;
      }),
    ),
  );
  const saved = new Map(
    (
      await db.setting.findMany({
        where: { key: { startsWith: 'content.' } },
        select: { key: true, updatedAt: true },
      })
    ).map((row) => [row.key.slice('content.'.length), row.updatedAt]),
  );

  return (
    <>
      <AdminPageHeader
        title="Website pages"
        description="Change the words, slideshows and pictures on the public website. News, the calendar, the gallery, exam results, testimonials and fees have their own pages in this menu; the school name, contacts and figures are in School settings."
        actions={
          <>
            <Link href="/admin/pictures" className={buttonClasses('secondary', 'sm')}>
              Site pictures
            </Link>
            <Link href="/admin/content-settings" className={buttonClasses('secondary', 'sm')}>
              Content settings
            </Link>
            <Link href="/admin/media" className={buttonClasses('secondary', 'sm')}>
              Media library
            </Link>
          </>
        }
      />
      <ul className="grid gap-4 md:grid-cols-2">
        {CONTENT_PAGE_KEYS.map((key) => {
          const page = CONTENT_PAGES[key];
          const savedAt = saved.get(key);
          const used = pictures.get(key) ?? [];
          const first = used[0];
          return (
            <li key={key}>
              <Card className="flex h-full flex-col gap-3">
                {first ? (
                  // eslint-disable-next-line @next/next/no-img-element -- optimised thumbnail URL
                  <img
                    src={thumbnailUrl(first.src, 640)}
                    alt=""
                    loading="lazy"
                    className="aspect-[16/7] w-full rounded-md object-cover"
                    style={{ objectPosition: first.focus }}
                  />
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-fg text-lg font-semibold">{page.title}</h2>
                  {savedAt ? (
                    <Badge tone="accent">Edited {formatDateTime(savedAt)}</Badge>
                  ) : (
                    <Badge tone="neutral">Original text</Badge>
                  )}
                </div>
                <p className="text-muted text-sm">{page.description}</p>
                <p className="text-subtle text-sm">
                  {used.length === 0
                    ? 'No pictures'
                    : `${used.length} picture${used.length === 1 ? '' : 's'}`}
                </p>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Link href={`/admin/content/${key}`} className={buttonClasses('primary', 'sm')}>
                    <FilePenLine aria-hidden size={16} strokeWidth={1.75} /> Edit
                  </Link>
                  <a
                    href={page.path}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClasses('ghost', 'sm')}
                  >
                    <ExternalLink aria-hidden size={16} strokeWidth={1.75} /> View
                  </a>
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </>
  );
}
