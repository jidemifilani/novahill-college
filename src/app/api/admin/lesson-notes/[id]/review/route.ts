import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { reviewLessonNote } from '@/server/lesson-note-service';

export const POST = withStaffApi<{ id: string }>(
  ['lesson_note.review'],
  async ({ request, params, actor }) => {
    await reviewLessonNote(actor, idParam(params, 'Lesson note'), await readJsonBody(request));
    return jsonOk({ reviewed: true });
  },
);
