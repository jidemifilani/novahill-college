import { NextResponse } from 'next/server';

import { db } from '@/lib/db';

/** Liveness and database reachability, for uptime checks. No details leak. */
export const GET = async () => {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: 'ok' }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json(
      { status: 'degraded' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
};
