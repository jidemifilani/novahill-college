#!/usr/bin/env node
/**
 * Applies the migrations to the integration-test database.
 *
 *   pnpm test:db:setup
 *
 * Target: TEST_DATABASE_URL, or DATABASE_URL with `_test` appended to the
 * database name. The name must end in `_test`, the same guard the suite uses
 * before it truncates anything, so a mistyped URL fails here first.
 */
import { spawnSync } from 'node:child_process';

import 'dotenv/config';

const deriveTestUrl = () => {
  if (process.env.TEST_DATABASE_URL) return process.env.TEST_DATABASE_URL;
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('Set TEST_DATABASE_URL, or DATABASE_URL so a test URL can be derived from it.');
  const url = new URL(base);
  const name = url.pathname.replace(/^\//, '') || 'novahill';
  url.pathname = `/${name.endsWith('_test') ? name : `${name}_test`}`;
  return url.toString();
};

const target = deriveTestUrl();
const databaseName = new URL(target).pathname.replace(/^\//, '');

if (!databaseName.endsWith('_test')) {
  console.error(`Refusing to migrate "${databaseName}": the integration database name must end in "_test".`);
  process.exit(1);
}

console.log(`Applying migrations to ${databaseName} ...`);
const result = spawnSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, DATABASE_URL: target },
});

if (result.status !== 0) {
  console.error('\nMigration failed. Is Docker running (docker compose up -d) and does the database exist?');
  console.error(`Create it with: docker exec novahill-db psql -U novahill -d postgres -c "CREATE DATABASE ${databaseName}"`);
  process.exit(result.status ?? 1);
}
console.log(`${databaseName} is ready for integration tests.`);
