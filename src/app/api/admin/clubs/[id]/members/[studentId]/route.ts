import { idParam } from '@/lib/api/params';
import { jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { removeClubMember } from '@/server/club-service';

export const DELETE = withStaffApi<{ id: string; studentId: string }>(
  ['club.manage'],
  async ({ params, actor }) => {
    await removeClubMember(
      actor,
      idParam(params, 'Club'),
      idParam({ id: params.studentId }, 'Student'),
    );
    return jsonOk({ removed: true });
  },
);
