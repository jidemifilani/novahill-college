import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStudentApi } from '@/lib/api/handler';
import { joinClub, leaveClub } from '@/server/club-service';

/** A student joins a club. */
export const POST = withStudentApi<{ id: string }>(async ({ params, student }) => {
  await joinClub(student, idParam(params, 'Club'));
  return jsonOk({ joined: true });
});

/** A student leaves a club. */
export const DELETE = withStudentApi<{ id: string }>(async ({ params, student }) => {
  await leaveClub(student, idParam(params, 'Club'));
  return jsonOk({ left: true });
});
