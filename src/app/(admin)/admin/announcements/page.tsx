import type { Metadata } from 'next';
import { Megaphone, Pin } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { dateToLagosLocal } from '@/lib/dates';
import { can } from '@/lib/rbac/guard';
import { formatDate, formatDateTime } from '@/lib/utils';
import { listClasses } from '@/server/academic-service';
import { listAnnouncements } from '@/server/announcement-service';

import { AnnouncementDialog } from './announcement-dialog';

export const metadata: Metadata = { title: 'Portal notices' };

export default async function AnnouncementsPage() {
  const user = await requireStaffPermission('announcement.read');
  const [notices, classes] = await Promise.all([
    listAnnouncements(actorFromUser(user)),
    listClasses(),
  ]);
  const classOptions = classes.map((item) => ({ id: item.id, name: item.name }));
  const now = new Date();

  return (
    <>
      <AdminPageHeader
        title="Portal notices"
        description="Short messages on the student portal, for the whole school or one class."
        actions={
          can(user, 'announcement.create') ? (
            <AnnouncementDialog
              classes={classOptions}
              defaults={{ title: '', body: '', classId: '', pinned: false, expiresAt: '' }}
            />
          ) : null
        }
      />
      {notices.length === 0 ? (
        <Card>
          <EmptyState icon={Megaphone} title="No notices yet">
            Post reminders about tests, trips or uniform days. Students see them when they sign in.
          </EmptyState>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {notices.map((notice) => {
            const expired = notice.expiresAt !== null && notice.expiresAt <= now;
            return (
              <li key={notice.id}>
                <Card className={expired ? 'opacity-70' : undefined}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {notice.pinned ? (
                          <Badge tone="gold">
                            <Pin aria-hidden size={12} strokeWidth={1.75} /> Pinned
                          </Badge>
                        ) : null}
                        <Badge tone="neutral">{notice.class?.name ?? 'Every student'}</Badge>
                        {expired ? <Badge tone="neutral">Expired</Badge> : null}
                      </div>
                      <h2 className="text-fg font-semibold">{notice.title}</h2>
                      <p className="text-muted line-clamp-3 text-sm whitespace-pre-line">
                        {notice.body}
                      </p>
                      <p className="text-subtle text-xs">
                        {formatDate(notice.publishedAt)}
                        {notice.author
                          ? ` · ${notice.author.firstName} ${notice.author.lastName}`
                          : ''}
                        {notice.expiresAt ? ` · hides ${formatDateTime(notice.expiresAt)}` : ''}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {can(user, 'announcement.update') ? (
                        <AnnouncementDialog
                          announcementId={notice.id}
                          classes={classOptions}
                          defaults={{
                            title: notice.title,
                            body: notice.body,
                            classId: notice.classId ?? '',
                            pinned: notice.pinned,
                            expiresAt: dateToLagosLocal(notice.expiresAt),
                          }}
                        />
                      ) : null}
                      {can(user, 'announcement.delete') ? (
                        <ApiAction
                          endpoint={`/api/admin/announcements/${notice.id}`}
                          method="DELETE"
                          variant="ghost"
                          success="Notice removed"
                          confirm={{
                            title: 'Remove this notice?',
                            description: 'Students will no longer see it.',
                            confirmLabel: 'Remove',
                          }}
                        >
                          Remove
                        </ApiAction>
                      ) : null}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
