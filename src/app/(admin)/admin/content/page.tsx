import type { Metadata } from 'next';
import Link from 'next/link';
import { ExternalLink, FilePenLine } from 'lucide-react';

import { AdminPageHeader } from '@/components/admin/page-header';
import { buttonClasses } from '@/components/ui/button';
import { Badge, Card } from '@/components/ui/surface';
import { requireStaffPermission } from '@/lib/auth/guards';
import { CONTENT_PAGE_KEYS, CONTENT_PAGES } from '@/lib/content/pages';
import { db } from '@/lib/db';
import { formatDateTime } from '@/lib/utils';

export const metadata: Metadata = { title: 'Website pages' };

/** Website → Pages: every editable public page, with when it was last changed. */
export default async function WebsitePagesIndex() {
  await requireStaffPermission('content.manage');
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
          <Link href="/admin/media" className={buttonClasses('secondary', 'sm')}>
            Media library
          </Link>
        }
      />
      <ul className="grid gap-4 md:grid-cols-2">
        {CONTENT_PAGE_KEYS.map((key) => {
          const page = CONTENT_PAGES[key];
          const savedAt = saved.get(key);
          return (
            <li key={key}>
              <Card className="flex h-full flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-fg text-lg font-semibold">{page.title}</h2>
                  {savedAt ? (
                    <Badge tone="accent">Edited {formatDateTime(savedAt)}</Badge>
                  ) : (
                    <Badge tone="neutral">Original text</Badge>
                  )}
                </div>
                <p className="text-muted text-sm">{page.description}</p>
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
