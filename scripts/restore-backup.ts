/**
 * Restores a records backup downloaded from Admin > Backups.
 *
 *   pnpm backup:restore <file.json.gz> --dry-run
 *   pnpm backup:restore <file.json.gz> --confirm <database name> [--wipe]
 *
 * --dry-run  reads and checks the file, shows what it holds, writes nothing.
 * --confirm  the name of the database being restored into (a guard against
 *            restoring into the wrong one). Required to write.
 * --wipe     empties the school's tables first. Without it, the restore only
 *            runs into an empty database (a fresh server after
 *            `pnpm prisma migrate deploy`).
 *
 * Everything runs in one transaction: if any row fails, nothing changes.
 * Sign-ins are cleared, so everyone signs in again afterwards.
 */
import 'dotenv/config';

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import { PrismaPg } from '@prisma/adapter-pg';

import { PrismaClient } from '../src/generated/prisma/client';
import { decodeBackup, restoreTables } from '../src/lib/backup/engine';

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const file = args.find((arg, index) => !arg.startsWith('--') && args[index - 1] !== '--confirm');

const fail = (message: string): never => {
  console.error(`\n${message}\n`);
  process.exit(1);
};

const main = async () => {
  if (!file) {
    fail(
      'Usage: pnpm backup:restore <file.json.gz> --dry-run\n       pnpm backup:restore <file.json.gz> --confirm <database name> [--wipe]',
    );
  }
  const bytes = readFileSync(file as string);
  const document = decodeBackup(bytes);
  const total = Object.values(document.counts).reduce((sum, n) => sum + n, 0);
  console.info(`Backup:    ${document.label} (${document.kind.toLowerCase()})`);
  console.info(`School:    ${document.school}`);
  console.info(`Made:      ${document.createdAt}`);
  console.info(`Schema:    ${document.migration ?? 'unknown'}`);
  console.info(`SHA-256:   ${createHash('sha256').update(bytes).digest('hex')}`);
  console.info(
    `Contents:  ${total} rows in ${Object.keys(document.tables).length} tables; students ${document.counts.students ?? 0}, score entries ${document.counts.score_entries ?? 0}, payments ${document.counts.payments ?? 0}, files ${document.counts.stored_files ?? 0}`,
  );

  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    const [{ name } = { name: '' }] = await db.$queryRawUnsafe<{ name: string }[]>(
      'SELECT current_database() AS name',
    );
    const [latest] = await db.$queryRawUnsafe<{ name: string }[]>(
      `SELECT migration_name AS name FROM "_prisma_migrations"
        WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`,
    );
    console.info(`Target:    database "${name}", schema ${latest?.name ?? 'unknown'}`);
    if (document.migration && latest?.name && document.migration > latest.name) {
      fail(
        'This backup comes from a newer version of the app than this database. Deploy the newer version (and run its migrations) first.',
      );
    }
    if (flag('--dry-run')) {
      console.info('\nDry run: the file is readable. Nothing was written.');
      return;
    }
    if (option('--confirm') !== name) {
      fail(`To write, pass --confirm ${name} (the target database's name).`);
    }
    const started = Date.now();
    const { restored, skipped } = await db.$transaction(
      (tx) => restoreTables(tx, document, { wipe: flag('--wipe') }),
      { timeout: 30 * 60_000, maxWait: 60_000 },
    );
    console.info(
      `\nRestored ${Object.values(restored).reduce((sum, n) => sum + n, 0)} rows into ${Object.keys(restored).length} tables in ${((Date.now() - started) / 1000).toFixed(1)}s.`,
    );
    if (skipped.length > 0) {
      console.warn(`Not restored (no such table in this version): ${skipped.join(', ')}`);
    }
    console.info(
      'Everyone signs in again. Payment keys are not in backups: re-enter them under Online payments.',
    );
  } finally {
    await db.$disconnect();
  }
};

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
