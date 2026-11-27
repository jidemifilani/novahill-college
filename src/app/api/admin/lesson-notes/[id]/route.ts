import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { updateLessonNote } from '@/server/lesson-note-service';

export const PATCH = withStaffApi<{ id: string }>(
  ['lesson_note.write'],
  async ({ request, params, actor }) => {
    const note = await updateLessonNote(
      actor,
      idParam(params, 'Lesson note'),
      await readJsonBody(request),
    );
    return jsonOk({ id: note.id });
  },
);
