'use client';

import { Eye, EyeOff } from 'lucide-react';

import { ApiAction } from '@/components/admin/api-action';

export const PublishToggle = ({
  classId,
  termId,
  published,
  incomplete,
}: {
  classId: string;
  termId: string;
  published: boolean;
  incomplete: number;
}) =>
  published ? (
    <ApiAction
      endpoint="/api/admin/results/publication"
      body={{ classId, termId, published: false }}
      success="Publication withdrawn. Scores are unlocked."
      confirm={{
        title: 'Withdraw these results?',
        description:
          'Students in this class will no longer see this term’s report, and teachers can edit scores again.',
        confirmLabel: 'Withdraw',
      }}
    >
      <EyeOff aria-hidden size={16} strokeWidth={1.75} /> Withdraw publication
    </ApiAction>
  ) : (
    <ApiAction
      endpoint="/api/admin/results/publication"
      body={{ classId, termId, published: true }}
      success="Results published to the student portal"
      variant="primary"
      size="md"
      confirm={{
        title: 'Publish results to students?',
        description:
          incomplete > 0
            ? `${incomplete} score(s) are still incomplete and will show as “Incomplete” on report cards. Scores lock once published.`
            : 'Every student in this class will see their report card. Scores lock once published.',
        confirmLabel: 'Publish',
        tone: 'primary',
      }}
    >
      <Eye aria-hidden size={16} strokeWidth={1.75} /> Publish to students
    </ApiAction>
  );
