import { jsonCreated, jsonOk } from '@/lib/api/responses';
import { withStaffApi } from '@/lib/api/handler';
import { idParam } from '@/lib/api/params';
import { PayloadTooLargeError } from '@/lib/request';
import {
  getStudentPhoto,
  removeStudentPhoto,
  studentPhotoUrl,
  uploadStudentPhoto,
} from '@/server/student-photo-service';

/** The passport photo, for staff only. Never cached by shared caches. */
export const GET = withStaffApi<{ id: string }>(['student.read'], async ({ actor, params }) => {
  const file = await getStudentPhoto(actor, idParam(params, 'Student'));
  return new Response(new Uint8Array(file.data), {
    headers: {
      'Content-Type': file.contentType,
      'Content-Length': String(file.sizeBytes),
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'private, max-age=3600',
      ETag: `"${file.sha256.slice(0, 32)}"`,
    },
  });
});

export const POST = withStaffApi<{ id: string }>(
  ['student.update'],
  async ({ request, actor, params }) => {
    if (Number(request.headers.get('content-length') ?? 0) > 9 * 1024 * 1024) {
      throw new PayloadTooLargeError(8 * 1024 * 1024);
    }
    const id = idParam(params, 'Student');
    const { fileId } = await uploadStudentPhoto(actor, id, await request.formData());
    return jsonCreated({ src: studentPhotoUrl(id, fileId) });
  },
);

export const DELETE = withStaffApi<{ id: string }>(
  ['student.update'],
  async ({ actor, params }) => {
    await removeStudentPhoto(actor, idParam(params, 'Student'));
    return jsonOk({ removed: true });
  },
);
