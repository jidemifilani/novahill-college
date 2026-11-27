import { NotebookPen } from 'lucide-react';

import { EmptyState } from '@/components/ui/feedback';
import { Badge, Card } from '@/components/ui/surface';
import { formatDateTime, paragraphs } from '@/lib/utils';

type HomeworkItem = {
  id: string;
  title: string;
  instructions: string;
  dueAt: Date;
  subject: { name: string };
};

/** Due within two days: worth flagging. */
const dueSoon = (dueAt: Date) => dueAt.getTime() < Date.now() + 2 * 86_400_000;

/** Homework for one class, soonest due first. Shared by the student and parent portals. */
export const HomeworkList = ({ items, empty }: { items: HomeworkItem[]; empty: string }) => {
  if (items.length === 0) {
    return (
      <Card>
        <EmptyState icon={NotebookPen} title="No homework due">
          {empty}
        </EmptyState>
      </Card>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.id}>
          <Card className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="accent">{item.subject.name}</Badge>
              <Badge tone={dueSoon(item.dueAt) ? 'warning' : 'neutral'}>
                Due {formatDateTime(item.dueAt)}
              </Badge>
            </div>
            <h3 className="text-fg font-semibold">{item.title}</h3>
            {paragraphs(item.instructions).map((text, index) => (
              <p key={index} className="text-muted text-sm whitespace-pre-line">
                {text}
              </p>
            ))}
          </Card>
        </li>
      ))}
    </ul>
  );
};
