import 'dotenv/config';

import pg from 'pg';

/**
 * The rate limiter is real in end-to-end runs: `next start` sets
 * x-forwarded-for, so every local test request shares one loopback IP bucket,
 * and repeated local runs would hit "5 applications per hour" by design.
 *
 * Before a run against localhost only, clear the counters for loopback
 * addresses and the example.com test emails. Nothing happens against any other
 * host, so this can never touch a real deployment's limits.
 */
export default async function globalSetup() {
  const base = new URL(
    process.env.E2E_BASE_URL ?? `http://localhost:${process.env.E2E_PORT ?? 3100}`,
  );
  if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) return;
  if (!process.env.DATABASE_URL) return;

  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const result = await client.query(
      `DELETE FROM rate_limit_counters
       WHERE key ~ ':(::1|127\\.0\\.0\\.1|::ffff:127\\.0\\.0\\.1)$' OR key LIKE '%@example.com'`,
    );
    console.log(`[e2e] cleared ${result.rowCount ?? 0} local rate-limit counter(s)`);
  } finally {
    await client.end();
  }
}
