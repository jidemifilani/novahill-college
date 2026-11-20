import { jsonOk } from '@/lib/api/responses';
import { parseBody, withApi } from '@/lib/api/handler';
import { grantApplicantAccess } from '@/lib/auth/applicant-access';
import { applicationStatusQuerySchema } from '@/lib/validation/public';
import { findApplicationStatus } from '@/server/application-service';

/**
 * Public: look up an application. POST rather than GET so the guardian's email
 * never lands in server logs or browser history as a query string. A match
 * also opens the applicant's own page for two hours (fee, booking, documents,
 * offer).
 */
export const POST = withApi(async ({ request, client }) => {
  const query = await parseBody(request, applicationStatusQuerySchema);
  const { applicationId, ...status } = await findApplicationStatus(
    query.reference,
    query.guardianEmail,
    client,
  );
  const response = jsonOk({ ...status, manageUrl: '/admissions/my-application' });
  grantApplicantAccess(response.cookies, applicationId);
  return response;
});
