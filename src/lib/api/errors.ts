/**
 * Application error taxonomy.
 *
 * Route handlers throw these and `withApi` turns them into HTTP responses.
 * Messages are written to be shown to the user: they say what happened and how
 * to fix it, and never blame the user (CLAUDE.md section 5). Anything
 * sensitive goes in `logContext`, which is logged and never sent to the client.
 *
 * This module has no server-only imports, so client code may import the types.
 */

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'VALIDATION_ERROR'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PRECONDITION_FAILED'
  | 'RATE_LIMITED'
  | 'PAYLOAD_TOO_LARGE'
  | 'INTERNAL_ERROR';

export type FieldError = {
  path: string;
  message: string;
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fieldErrors?: FieldError[];
  readonly logContext?: Record<string, unknown>;
  readonly retryAfter?: number;

  constructor(
    code: ErrorCode,
    status: number,
    message: string,
    options?: {
      fieldErrors?: FieldError[];
      logContext?: Record<string, unknown>;
      retryAfter?: number;
      cause?: unknown;
    },
  ) {
    super(message, options?.cause === undefined ? undefined : { cause: options.cause });
    this.name = new.target.name;
    this.code = code;
    this.status = status;
    if (options?.fieldErrors) this.fieldErrors = options.fieldErrors;
    if (options?.logContext) this.logContext = options.logContext;
    if (options?.retryAfter !== undefined) this.retryAfter = options.retryAfter;
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'The request could not be understood.', fieldErrors?: FieldError[]) {
    super('BAD_REQUEST', 400, message, fieldErrors ? { fieldErrors } : undefined);
  }
}

export class ValidationError extends AppError {
  constructor(fieldErrors: FieldError[], message = 'Some fields need your attention.') {
    super('VALIDATION_ERROR', 422, message, { fieldErrors });
  }
}

export class UnauthenticatedError extends AppError {
  constructor(message = 'Please sign in to continue.') {
    super('UNAUTHENTICATED', 401, message);
  }
}

export class ForbiddenError extends AppError {
  constructor(
    message = 'Your account does not have access to that. Ask an administrator if you need it.',
    logContext?: Record<string, unknown>,
  ) {
    super('FORBIDDEN', 403, message, logContext ? { logContext } : undefined);
  }
}

export class NotFoundError extends AppError {
  constructor(resource = 'Record') {
    super('NOT_FOUND', 404, `${resource} not found. It may have been removed.`);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'That clashes with an existing record.', fieldErrors?: FieldError[]) {
    super('CONFLICT', 409, message, fieldErrors ? { fieldErrors } : undefined);
  }
}

export class PreconditionFailedError extends AppError {
  constructor(message: string) {
    super('PRECONDITION_FAILED', 412, message);
  }
}

export class RateLimitError extends AppError {
  constructor(retryAfter: number, message?: string) {
    const minutes = Math.max(1, Math.ceil(retryAfter / 60));
    super(
      'RATE_LIMITED',
      429,
      message ??
        `Too many attempts in a short time. Please wait about ${minutes} minute(s) and try again.`,
      { retryAfter },
    );
  }
}

export const isAppError = (value: unknown): value is AppError => value instanceof AppError;

type PrismaLikeError = { code?: unknown; meta?: { target?: unknown } };

/** Maps a Prisma runtime error onto the taxonomy, or undefined if unknown. */
export const mapPrismaError = (error: unknown): AppError | undefined => {
  if (typeof error !== 'object' || error === null) return undefined;
  const candidate = error as PrismaLikeError;
  if (typeof candidate.code !== 'string') return undefined;

  switch (candidate.code) {
    case 'P2002': {
      const target = candidate.meta?.target;
      const fields = Array.isArray(target)
        ? target.filter((item): item is string => typeof item === 'string')
        : typeof target === 'string'
          ? [target]
          : [];
      const label = fields.length > 0 ? fields.join(', ') : 'value';
      return new ConflictError(
        `A record with that ${label} already exists. Choose a different one.`,
        fields.map((path) => ({ path, message: 'Already in use.' })),
      );
    }
    case 'P2003':
      return new ConflictError('A related record is missing or still in use.');
    case 'P2025':
      return new NotFoundError();
    default:
      return undefined;
  }
};
