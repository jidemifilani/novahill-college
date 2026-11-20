import 'server-only';

import { NextResponse } from 'next/server';

import type { ErrorCode, FieldError } from './errors';

/**
 * Every API response uses one of two envelopes:
 *   success -> { data, meta? }
 *   failure -> { error: { code, message, fieldErrors?, requestId } }
 */

export type PageMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type ApiFailure = {
  error: { code: ErrorCode; message: string; fieldErrors?: FieldError[]; requestId: string };
};

const noStore = { 'Cache-Control': 'no-store, max-age=0' } as const;

export const jsonOk = <T>(
  data: T,
  init?: { meta?: Record<string, unknown>; status?: number; headers?: HeadersInit },
): NextResponse =>
  NextResponse.json(init?.meta ? { data, meta: init.meta } : { data }, {
    status: init?.status ?? 200,
    headers: { ...noStore, ...(init?.headers ?? {}) },
  });

export const jsonCreated = <T>(data: T): NextResponse => jsonOk(data, { status: 201 });

export const jsonError = (
  status: number,
  body: ApiFailure['error'],
  headers?: HeadersInit,
): NextResponse =>
  NextResponse.json({ error: body } satisfies ApiFailure, {
    status,
    headers: { ...noStore, ...(headers ?? {}) },
  });

export const buildPageMeta = (page: number, pageSize: number, total: number): PageMeta => ({
  page,
  pageSize,
  total,
  totalPages: pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1,
});
