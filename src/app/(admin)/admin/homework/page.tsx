import type { Metadata } from 'next';
import { NotebookPen } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { dateToLagosLocal } from '@/lib/dates';
import { formatDateTime } from '@/lib/utils';
import { homeworkTargets, listMyHomework } from '@/server/homework-service';

import { HomeworkDialog } from './homework-dialog';

export const metadata: Metadata = { title: 'Homework' };

/** Recommendation 39: work set for a class, visible to its students and parents. */
export default async function HomeworkPage() {
  const user = await requireStaffPermission('homework.manage');
  const actor = actorFromUser(user);
  const [rows, targets] = await Promise.all([listMyHomework(actor), homeworkTargets(actor)]);
  const now = new Date();
  const nextWeek = new Date(now.getTime() + 7 * 86_400_000);
  nextWeek.setHours(8, 0, 0, 0);

  return (
    <>
      <AdminPageHeader
        title="Homework"
        description="Set work for the classes and subjects you teach. Students see it on their portal and parents in the parent portal."
        actions={<HomeworkDialog targets={targets} defaultDue={dateToLagosLocal(nextWeek)} />}
      />
      {targets.length === 0 ? (
        <Card className="mb-4">
          <p className="text-muted text-sm">
            You have no teaching assignments yet, so there is nowhere to set homework. The exams
            office assigns teachers to classes and subjects.
          </p>
        </Card>
      ) : null}
      {rows.length === 0 ? (
        <Card>
          <EmptyState icon={NotebookPen} title="No homework set yet">
            Homework you set appears here, newest first.
          </EmptyState>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((row) => {
            const overdue = row.dueAt < now;
            return (
              <li key={row.id}>
                <Card className={overdue ? 'opacity-75' : undefined}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="neutral">{row.className}</Badge>
                        <Badge tone="accent">{row.subject.name}</Badge>
                        {overdue ? <Badge tone="neutral">Past due</Badge> : null}
                      </div>
                      <h2 className="text-fg font-semibold">{row.title}</h2>
                      <p className="text-muted line-clamp-3 text-sm whitespace-pre-line">
                        {row.instructions}
                      </p>
                      <p className="text-subtle text-xs">Due {formatDateTime(row.dueAt)}</p>
                    </div>
                    <ApiAction
                      endpoint={`/api/admin/homework/${row.id}`}
                      method="DELETE"
                      variant="ghost"
                      success="Homework removed"
                      confirm={{
                        title: 'Remove this homework?',
                        description: 'Students and parents will no longer see it.',
                        confirmLabel: 'Remove',
                      }}
                    >
                      Remove
                    </ApiAction>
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
