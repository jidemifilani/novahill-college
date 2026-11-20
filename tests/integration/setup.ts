import { beforeAll } from 'vitest';

import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';

/**
 * Integration tests run the real services against PostgreSQL. The guard below
 * matters most: the suite refuses to run unless the database name ends in
 * `_test`, so a stray DATABASE_URL can never truncate real data.
 */

const assertSafeDatabase = (): string => {
  const name = new URL(serverEnv.DATABASE_URL).pathname.replace(/^\//, '');
  if (!name.endsWith('_test')) {
    throw new Error(
      `Integration tests refuse to run against "${name}". Use a database whose name ends in "_test".`,
    );
  }
  return name;
};

/** Empties every table except the migrations ledger. */
export const truncateAll = async (): Promise<void> => {
  assertSafeDatabase();
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length === 0) return;
  await db.$executeRawUnsafe(
    `TRUNCATE TABLE ${tables.map((t) => `"public"."${t.tablename}"`).join(', ')} RESTART IDENTITY CASCADE`,
  );
};

beforeAll(async () => {
  const name = assertSafeDatabase();
  try {
    await db.$queryRaw`SELECT 1 FROM "users" LIMIT 1`;
  } catch {
    throw new Error(
      `Integration tests: the schema is missing from "${name}". Run: pnpm test:db:setup`,
    );
  }
});
