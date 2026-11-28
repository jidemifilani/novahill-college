import { NotFoundError } from '@/lib/api/errors';
import { jsonCreated } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { PayloadTooLargeError } from '@/lib/request';
import { submitJobApplication } from '@/server/careers-service';

/** A job application with its CV (multipart, PDF up to 5 MB). */
export const POST = withApi<{ slug: string }>(async ({ request, params, client }) => {
  if (!/^[a-z0-9-]{1,120}$/.test(params.slug)) throw new NotFoundError('Vacancy');
  if (Number(request.headers.get('content-length') ?? 0) > 6 * 1024 * 1024) {
    throw new PayloadTooLargeError(5 * 1024 * 1024);
  }
  return jsonCreated(await submitJobApplication(params.slug, await request.formData(), client));
});
