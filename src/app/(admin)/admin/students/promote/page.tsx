import type { Metadata } from 'next';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { InlineAlert } from '@/components/ui/feedback';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { formatDateTime } from '@/lib/utils';
import { previewPromotion } from '@/server/promotion-service';

import { PromotionForm } from './promotion-form';

export const metadata: Metadata = { title: 'End-of-session promotion' };

/** Recommendation 34: every class up together, with exceptions and an undo. */
export default async function PromotionPage() {
  const user = await requireStaffPermission('student.promote');
  const preview = await previewPromotion(actorFromUser(user));

  return (
    <>
      <AdminPageHeader
        back={{ href: '/admin/students', label: 'Students' }}
        title="End-of-session promotion"
        description="Each class moves to the class shown, SSS 3 graduates, and anyone you tick stays where they are. Run it once, after the third-term results are published."
      />
      {preview.lastBatch ? (
        <InlineAlert
          tone="info"
          title={`Last run: ${preview.lastBatch.label}`}
          live={false}
          className="mb-4"
        >
          <span className="flex flex-wrap items-center gap-3">
            {formatDateTime(preview.lastBatch.createdAt)}, {preview.lastBatch.moves} students moved.
            <ApiAction
              endpoint={`/api/admin/students/promote/${preview.lastBatch.id}/revert`}
              success="Promotion undone"
              variant="ghost"
              confirm={{
                title: 'Undo the last promotion?',
                description:
                  'Every student it moved goes back to their old class and status, unless someone has moved them since.',
                confirmLabel: 'Undo promotion',
              }}
            >
              Undo it
            </ApiAction>
          </span>
        </InlineAlert>
      ) : null}
      <PromotionForm label={preview.label} classes={preview.classes} />
    </>
  );
}
