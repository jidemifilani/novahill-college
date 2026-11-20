import 'server-only';

import type { NextRequest } from 'next/server';

import { UnauthenticatedError } from '../api/errors';

import { APPLICANT_COOKIE, readApplicantAccess } from './applicant-access';

/** The application the request may act on, from the signed applicant cookie. */
export const requireApplicant = (request: NextRequest): string => {
  const id = readApplicantAccess(request.cookies.get(APPLICANT_COOKIE)?.value);
  if (!id) {
    throw new UnauthenticatedError(
      'For your security this page has timed out. Check your application status again to continue.',
    );
  }
  return id;
};
