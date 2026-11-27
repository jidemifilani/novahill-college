import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { submitLessonNote } from '@/server/lesson-note-service';

export const POST = withStaffApi<{ id: string }>(
  ['lesson_note.write'],
  async ({ params, actor }) => {
    await submitLessonNote(actor, idParam(params, 'Lesson note'));
    return jsonOk({ submitted: true });
  },
);
