'use client';

import type { FieldError } from '@/lib/api/errors';

/**
 * Browser API client. Every mutating call echoes the CSRF cookie into the
 * `x-csrf-token` header, so no caller can forget. Failures become an `ApiError`
 * carrying field errors that a form can map back onto its inputs.
 */

const CSRF_COOKIE = 'ecom_csrf';
const CSRF_HEADER = 'x-csrf-token';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fieldErrors: FieldError[];

  constructor(status: number, code: string, message: string, fieldErrors: FieldError[] = []) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
  }

  get byField(): Record<string, string> {
    const map: Record<string, string> = {};
    for (const error of this.fieldErrors) map[error.path] ??= error.message;
    return map;
  }
}

const readCsrfToken = (): string | null => {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.split('; ').find((entry) => entry.startsWith(`${CSRF_COOKIE}=`));
  return match ? decodeURIComponent(match.slice(CSRF_COOKIE.length + 1)) : null;
};

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

type Envelope<T> = {
  data?: T;
  meta?: Record<string, unknown>;
  error?: { code: string; message: string; fieldErrors?: FieldError[] };
};

const request = async <T>(path: string, method: Method, body?: unknown): Promise<T> => {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  // The browser sets the multipart boundary itself for FormData.
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') {
    const token = readCsrfToken();
    if (token) headers[CSRF_HEADER] = token;
  }

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      credentials: 'same-origin',
      ...(body !== undefined ? { body: isForm ? (body as FormData) : JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'We could not reach the server. Check your connection and try again.',
    );
  }

  if (response.status === 204) return undefined as T;

  const isJson = (response.headers.get('content-type') ?? '').includes('application/json');
  if (!isJson) {
    if (response.ok) return undefined as T;
    throw new ApiError(
      response.status,
      'UNEXPECTED_RESPONSE',
      'The server sent an unexpected reply. Please try again.',
    );
  }

  const payload = (await response.json()) as Envelope<T>;
  if (!response.ok || payload.error) {
    throw new ApiError(
      response.status,
      payload.error?.code ?? 'UNKNOWN',
      payload.error?.message ?? 'That could not be completed. Please try again.',
      payload.error?.fieldErrors ?? [],
    );
  }
  return payload.data as T;
};

export const api = {
  get: <T>(path: string) => request<T>(path, 'GET'),
  post: <T>(path: string, body?: unknown) => request<T>(path, 'POST', body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>(path, 'PATCH', body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>(path, 'PUT', body ?? {}),
  delete: <T>(path: string) => request<T>(path, 'DELETE'),
  /** multipart/form-data, for file uploads. */
  upload: <T>(path: string, form: FormData) => request<T>(path, 'POST', form),
};

export const toErrorMessage = (error: unknown): string => {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return 'Something went wrong. Please try again.';
};
