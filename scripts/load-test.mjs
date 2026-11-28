#!/usr/bin/env node
/**
 * Read-only load test (recommendation 43). Fires concurrent GET requests at
 * the busiest public pages and the health check, and reports throughput and
 * latency percentiles per route. Nothing is written to the database.
 *
 *   pnpm build && pnpm start -p 3007
 *   node scripts/load-test.mjs http://localhost:3007 [seconds per route] [concurrency]
 *
 * Exits 1 when any route has more than 1% errors or a 95th percentile above
 * 1.5 s. Results-day and admissions-day traffic is mostly these pages.
 */

const base = (process.argv[2] ?? 'http://localhost:3007').replace(/\/$/, '');
const SECONDS = Number(process.argv[3] ?? 15);
const CONCURRENCY = Number(process.argv[4] ?? 25);
const ROUTES = ['/', '/news', '/admissions', '/results/check', '/transport', '/api/health'];
const P95_LIMIT_MS = 1500;

if (/localhost:300[05]\b/.test(base) && !process.env.ALLOW_DEV) {
  console.error(
    'That looks like a development server; load-test the production build (pnpm start).',
  );
  process.exit(1);
}

const percentile = (sorted, p) =>
  sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;

const hammer = async (route) => {
  const latencies = [];
  let errors = 0;
  const stopAt = Date.now() + SECONDS * 1000;
  const worker = async () => {
    while (Date.now() < stopAt) {
      const started = performance.now();
      try {
        const response = await fetch(`${base}${route}`, {
          headers: { 'user-agent': 'novahill-load-test' },
        });
        await response.arrayBuffer();
        if (!response.ok) errors += 1;
      } catch {
        errors += 1;
      }
      latencies.push(performance.now() - started);
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  latencies.sort((a, b) => a - b);
  return {
    route,
    requests: latencies.length,
    rps: Math.round(latencies.length / SECONDS),
    p50: Math.round(percentile(latencies, 50)),
    p95: Math.round(percentile(latencies, 95)),
    p99: Math.round(percentile(latencies, 99)),
    errors,
  };
};

let failed = false;
console.log(
  `Load test: ${CONCURRENCY} concurrent clients, ${SECONDS}s per route, against ${base}\n`,
);
console.log(
  'route'.padEnd(18),
  'requests'.padStart(9),
  'req/s'.padStart(7),
  'p50 ms'.padStart(8),
  'p95 ms'.padStart(8),
  'p99 ms'.padStart(8),
  'errors'.padStart(7),
);
for (const route of ROUTES) {
  const row = await hammer(route);
  const errorRate = row.requests ? row.errors / row.requests : 1;
  const bad = errorRate > 0.01 || row.p95 > P95_LIMIT_MS;
  if (bad) failed = true;
  console.log(
    route.padEnd(18),
    String(row.requests).padStart(9),
    String(row.rps).padStart(7),
    String(row.p50).padStart(8),
    String(row.p95).padStart(8),
    String(row.p99).padStart(8),
    String(row.errors).padStart(7),
    bad ? '  OVER LIMIT' : '',
  );
}
process.exit(failed ? 1 : 0);
