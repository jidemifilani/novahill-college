import 'server-only';

import type { NextRequest } from 'next/server';
import type { z } from 'zod';

import type { PermissionKey } from '../rbac/permissions';
import {
  requireGuardian,
  requirePermission,
  requireStudent,
  requireUser,
  type CurrentGuardian,
  type CurrentStudent,
  type CurrentUser,
} from '../auth/current-user';
import { assertCsrfToken, assertSameOrigin, isSafeMethod } from '../csrf';
import { isProduction } from '../env';
import { logger } from '../logger';
import { reportError } from '../monitoring/error-reporter';
import { enforceRateLimit } from '../rate-limit';
import { getClientInfo, readJsonBody, type ClientInfo } from '../request';
import type { ServiceActor } from '@/server/types';

import { ForbiddenError, isAppError, mapPrismaError } from './errors';
import { jsonError } from './responses';
import { parseWith } from './validate';

/**
 * The single entry point for every API route, so no route can forget CSRF,
 * rate limiting, authorization or error mapping.
 *
 *   withApi        - public endpoints (they choose their own rate-limit bucket)
 *   withStaffApi   - staff endpoints: session + requirePermission + write limit
 *   withStudentApi - student portal endpoints: student session + write limit
 */

export type ApiContext<TParams> = {
  request: NextRequest;
  params: TParams;
  client: ClientInfo;
  searchParams: URLSearchParams;
};

type RouteContext<TParams> = { params: Promise<TParams> };

export const withApi = <TParams = Record<string, never>>(
  handler: (context: ApiContext<TParams>) => Promise<Response>,
) => {
  return async (request: NextRequest, context?: RouteContext<TParams>): Promise<Response> => {
    const client = getClientInfo(request);
    const started = Date.now();
    try {
      if (!isSafeMethod(request.method)) {
        assertSameOrigin(request);
        await assertCsrfToken(request);
      }
      const params = (context ? await context.params : {}) as TParams;
      const response = await handler({
        request,
        params,
        client,
        searchParams: new URL(request.url).searchParams,
      });
      response.headers.set('x-request-id', client.requestId);
      return response;
    } catch (error) {
      return toErrorResponse(error, client, {
        method: request.method,
        path: new URL(request.url).pathname,
        durationMs: Date.now() - started,
      });
    }
  };
};

export const actorFrom = (user: CurrentUser, client: ClientInfo): ServiceActor => ({
  id: user.id,
  label: user.email,
  permissions: user.permissions,
  roleKeys: user.roleKeys,
  level: user.level,
  sessionId: user.sessionId,
  ipAddress: client.ipAddress,
  userAgent: client.userAgent,
  requestId: client.requestId,
});

export const withStaffApi = <TParams = Record<string, never>>(
  permissions: readonly PermissionKey[] | 'authenticated',
  handler: (
    context: ApiContext<TParams> & { user: CurrentUser; actor: ServiceActor },
  ) => Promise<Response>,
  options: { allowWithoutMfa?: boolean } = {},
) =>
  withApi<TParams>(async (context) => {
    const user =
      permissions === 'authenticated'
        ? await requireUser()
        : await requirePermission(...permissions);
    // Staff whose role requires two-factor sign-in can do nothing else until it is set up.
    if (user.mfaRequired && !user.mfaEnabled && !options.allowWithoutMfa) {
      throw new ForbiddenError(
        'Set up two-factor sign-in from My account before using the staff area.',
      );
    }
    if (!isSafeMethod(context.request.method)) await enforceRateLimit('staff-write', user.id);
    return handler({ ...context, user, actor: actorFrom(user, context.client) });
  });

export const withStudentApi = <TParams = Record<string, never>>(
  handler: (context: ApiContext<TParams> & { student: CurrentStudent }) => Promise<Response>,
) =>
  withApi<TParams>(async (context) => {
    const student = await requireStudent();
    if (!isSafeMethod(context.request.method)) await enforceRateLimit('student-write', student.id);
    return handler({ ...context, student });
  });

export const withParentApi = <TParams = Record<string, never>>(
  handler: (context: ApiContext<TParams> & { guardian: CurrentGuardian }) => Promise<Response>,
) =>
  withApi<TParams>(async (context) => {
    const guardian = await requireGuardian();
    if (!isSafeMethod(context.request.method)) await enforceRateLimit('parent-write', guardian.id);
    return handler({ ...context, guardian });
  });

/** Parses a JSON body against a shared Zod schema, mapping issues to fields. */
export const parseBody = async <TSchema extends z.ZodType>(
  request: Request,
  schema: TSchema,
): Promise<z.infer<TSchema>> => {
  const body = await readJsonBody(request);
  return parseWith(schema, body);
};

export { parseWith };

const toErrorResponse = (
  error: unknown,
  client: ClientInfo,
  context: Record<string, unknown>,
): Response => {
  const appError = isAppError(error) ? error : mapPrismaError(error);

  if (appError) {
    const headers: Record<string, string> = { 'x-request-id': client.requestId };
    if (appError.retryAfter !== undefined) headers['Retry-After'] = String(appError.retryAfter);

    const log = appError.status >= 500 ? logger.error : logger.debug;
    log(`${appError.code}: ${appError.message}`, {
      ...context,
      requestId: client.requestId,
      ...(appError.logContext ?? {}),
    });

    return jsonError(
      appError.status,
      {
        code: appError.code,
        message: appError.message,
        ...(appError.fieldErrors ? { fieldErrors: appError.fieldErrors } : {}),
        requestId: client.requestId,
      },
      headers,
    );
  }

  void reportError(error, {
    path: typeof context.path === 'string' ? context.path : undefined,
    method: typeof context.method === 'string' ? context.method : undefined,
    kind: 'api',
    requestId: client.requestId,
  });

  return jsonError(
    500,
    {
      code: 'INTERNAL_ERROR',
      message: isProduction
        ? 'Something went wrong on our side. Please try again in a moment.'
        : `Unhandled server error: ${error instanceof Error ? error.message : String(error)}`,
      requestId: client.requestId,
    },
    { 'x-request-id': client.requestId },
  );
};
