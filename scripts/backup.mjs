#!/usr/bin/env node
/**
 * Local database backup with a restore check (recommendation 7).
 *
 *   node scripts/backup.mjs            dump DATABASE_URL into backups/, then prove it restores
 *   node scripts/backup.mjs --no-check dump only
 *
 * Uses pg_dump / pg_restore from PATH when present, otherwise runs them inside
 * the docker compose container (novahill-db), so Windows machines without the
 * PostgreSQL client still work. The restore check loads the dump into a
 * throwaway database on the same server, compares row counts with the source,
 * and drops the throwaway database. Exit code 1 means the backup cannot be
 * trusted.
 *
 * Production backups run nightly in .github/workflows/backup.yml, encrypted.
 */
import 'dotenv/config';

import { spawnSync } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';

const CONTAINER = 'novahill-db';
const TABLES = ['users', 'students', 'score_entries', 'applications', 'audit_logs', 'news_posts'];

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}
const parsed = new URL(url);
const dbName = parsed.pathname.replace(/^\//, '');
const user = decodeURIComponent(parsed.username);
const password = decodeURIComponent(parsed.password);

const onPath = (binary) => spawnSync(binary, ['--version'], { encoding: 'utf8' }).status === 0;
const useDocker = !onPath('pg_dump');
if (useDocker) {
  const inspect = spawnSync('docker', ['inspect', '-f', '{{.State.Running}}', CONTAINER], {
    encoding: 'utf8',
  });
  if (inspect.stdout.trim() !== 'true') {
    console.error(`pg_dump is not installed and the ${CONTAINER} container is not running.`);
    process.exit(1);
  }
}

/** Runs a PostgreSQL client tool locally or in the container. */
const pg = (tool, args, { input } = {}) => {
  const env = { ...process.env, PGPASSWORD: password };
  const result = useDocker
    ? spawnSync(
        'docker',
        ['exec', '-i', '-e', `PGPASSWORD=${password}`, CONTAINER, tool, ...args],
        {
          input,
          maxBuffer: 1024 * 1024 * 1024,
        },
      )
    : spawnSync(tool, args, { input, env, maxBuffer: 1024 * 1024 * 1024 });
  if (result.status !== 0) {
    throw new Error(`${tool} failed: ${result.stderr?.toString() ?? 'unknown error'}`);
  }
  return result.stdout;
};

// Inside the container the server is always on its own port 5432.
const host = useDocker
  ? ['-h', 'localhost', '-p', '5432']
  : ['-h', parsed.hostname, '-p', parsed.port || '5432'];
const conn = (database) => [...host, '-U', user, '-d', database];

const counts = (database) =>
  Object.fromEntries(
    TABLES.map((table) => [
      table,
      Number(
        pg('psql', [...conn(database), '-tA', '-c', `select count(*) from "${table}"`])
          .toString()
          .trim(),
      ),
    ]),
  );

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
mkdirSync('backups', { recursive: true });
const file = join('backups', `${dbName}-${stamp}.dump`);

console.info(`Dumping ${dbName}${useDocker ? ` (via the ${CONTAINER} container)` : ''}...`);
writeFileSync(
  file,
  pg('pg_dump', [...conn(dbName), '--format=custom', '--no-owner', '--no-privileges']),
);
console.info(`Wrote ${file} (${(statSync(file).size / 1024).toFixed(0)} KB)`);

if (process.argv.includes('--no-check')) process.exit(0);

const scratch = `${dbName}_restore_check`;
let ok = false;
try {
  pg('psql', [...conn(dbName), '-c', `DROP DATABASE IF EXISTS "${scratch}"`]);
  pg('psql', [...conn(dbName), '-c', `CREATE DATABASE "${scratch}"`]);
  pg('pg_restore', [...conn(scratch), '--no-owner', '--exit-on-error'], {
    input: readFileSync(file),
  });
  const source = counts(dbName);
  const restored = counts(scratch);
  ok = TABLES.every((table) => source[table] === restored[table]);
  for (const table of TABLES) {
    const mark = source[table] === restored[table] ? 'ok ' : 'BAD';
    console.info(
      `  ${mark} ${table.padEnd(16)} source ${source[table]}  restored ${restored[table]}`,
    );
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
} finally {
  try {
    pg('psql', [...conn(dbName), '-c', `DROP DATABASE IF EXISTS "${scratch}"`]);
  } catch {
    console.warn(`Could not drop ${scratch}; drop it by hand.`);
  }
}

if (!ok) {
  console.error('RESTORE CHECK FAILED: do not rely on this backup.');
  unlinkSync(file);
  process.exit(1);
}
console.info('Restore check passed: the backup restores with identical row counts.');
