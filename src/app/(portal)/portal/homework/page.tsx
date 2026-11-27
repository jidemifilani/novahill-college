import type { Metadata } from 'next';

import { HomeworkList } from '@/components/teaching/homework-list';
import { Eyebrow } from '@/components/ui/surface';
import { requireStudentPage } from '@/lib/auth/guards';
import { listHomeworkForClass } from '@/server/homework-service';

export const metadata: Metadata = { title: 'Homework', robots: { index: false } };

export default async function PortalHomeworkPage() {
  const student = await requireStudentPage();
  const items = await listHomeworkForClass(student.classId);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Eyebrow>{student.className ?? 'Homework'}</Eyebrow>
        <h1 className="text-headline text-fg">Homework</h1>
      </div>
      <HomeworkList
        items={items}
        empty="Your teachers have not set anything that is due. Well done."
      />
    </div>
  );
}
