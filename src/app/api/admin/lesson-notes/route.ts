import { jsonCreated } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { readJsonBody } from '@/lib/request';
import { createLessonNote } from '@/server/lesson-note-service';

export const POST = withStaffApi(['lesson_note.write'], async ({ request, actor }) => {
  const note = await createLessonNote(actor, await readJsonBody(request));
  return jsonCreated({ id: note.id });
});
