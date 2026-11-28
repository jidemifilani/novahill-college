import { jsonOk } from '@/lib/api/responses';
import { withApi } from '@/lib/api/handler';
import { isProduction } from '@/lib/env';
import { readJsonBody } from '@/lib/request';
import {
  RESULT_VIEW_COOKIE,
  RESULT_VIEW_SECONDS,
  redeemResultPin,
} from '@/server/result-pin-service';

/**
 * Uses a PIN once and sets a short-lived, HttpOnly pass for /results/view,
 * so the result can be refreshed and printed without using the PIN again.
 */
export const POST = withApi(async ({ request, client }) => {
  const { pass, usesLeft } = await redeemResultPin(await readJsonBody(request), client);
  const response = jsonOk({ usesLeft, next: '/results/view' });
  response.cookies.set(RESULT_VIEW_COOKIE, pass, {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax',
    path: '/results',
    maxAge: RESULT_VIEW_SECONDS,
  });
  return response;
});
