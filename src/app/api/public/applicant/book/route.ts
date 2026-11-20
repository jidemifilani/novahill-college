import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { requireApplicant } from '@/lib/auth/applicant-request';
import { readJsonBody } from '@/lib/request';
import { bookAssessment } from '@/server/applicant-service';

export const POST = withApi(async ({ request }) =>
  jsonOk(await bookAssessment(requireApplicant(request), await readJsonBody(request))),
);
