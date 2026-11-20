import { PayloadTooLargeError } from '@/lib/request';
import { jsonCreated } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { requireApplicant } from '@/lib/auth/applicant-request';
import { uploadApplicationDocument } from '@/server/applicant-service';

/** Multipart upload of one document (3 MB limit, checked again after reading). */
export const POST = withApi(async ({ request }) => {
  const applicationId = requireApplicant(request);
  const length = Number(request.headers.get('content-length') ?? 0);
  if (length > 4 * 1024 * 1024) throw new PayloadTooLargeError(3 * 1024 * 1024);
  return jsonCreated(await uploadApplicationDocument(applicationId, await request.formData()));
});
