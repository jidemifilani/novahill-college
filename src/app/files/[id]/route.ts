import { NextResponse } from 'next/server';

import { db } from '@/lib/db';
import { isUuid } from '@/lib/ids';
import { fileResponseHeaders } from '@/server/storage-service';

/**
 * Public files only (gallery photos). Private uploads are never served here,
 * whatever id is asked for. Content never changes for an id, so browsers and
 * the CDN may cache it for a year.
 */
export const GET = async (_request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  if (!isUuid(id)) return new NextResponse(null, { status: 404 });
  const file = await db.storedFile.findFirst({ where: { id, isPublic: true } });
  if (!file) return new NextResponse(null, { status: 404 });
  return new Response(new Uint8Array(file.data), { headers: fileResponseHeaders(file) });
};
