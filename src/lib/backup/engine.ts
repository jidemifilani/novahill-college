import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';

/**
 * Whole-database backup and restore, done by Postgres itself.
 *
 * Each table is read as JSON with json_agg (Postgres writes every type
 * losslessly: dates, bytes as \x hex, enums, arrays, JSON) and written back
 * with json_populate_recordset, which applies each column's own input rules.
 * Restoring names its columns, so a backup taken before a column was added
 * still restores (the new column takes its default).
 *
 * No server-only imports and no Prisma model knowledge: the app, the restore
 * script and the tests all share this file, and it reads the table list and
 * foreign keys from the database catalogue, so new tables are included
 * automatically.
 */

/** Never backed up: live sign-ins, one-time tokens, throttling, and backups themselves. */
export const EXCLUDED_TABLES = [
  '_prisma_migrations',
  'backups',
  'sessions',
  'mfa_challenges',
  'password_reset_tokens',
  'guardian_tokens',
  'whatsapp_link_codes',
  'rate_limit_counters',
  'login_attempts',
] as const;

/** Rows left out of a table: payment and WhatsApp keys never leave the server. */
const ROW_FILTERS: Record<string, string> = {
  settings: `"key" NOT IN ('payments.config', 'whatsapp.config')`,
};

export const BACKUP_FORMAT = 'novahill-backup';
export const BACKUP_VERSION = 1;

export type RawClient = {
  $queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T>;
  $executeRawUnsafe(query: string, ...values: unknown[]): Promise<number>;
};

export type BackupDocument = {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  kind: string;
  label: string;
  school: string;
  migration: string | null;
  counts: Record<string, number>;
  tables: Record<string, Record<string, unknown>[]>;
};

const quote = (identifier: string) => `"${identifier.replaceAll('"', '""')}"`;

type TableInfo = { name: string; columns: string[]; hasBytes: boolean };

/** Tables in the current schema that a backup covers, with their columns. */
export const backupTables = async (client: RawClient): Promise<TableInfo[]> => {
  const rows = await client.$queryRawUnsafe<{ table: string; column: string; udt: string }[]>(
    `SELECT c.table_name AS "table", c.column_name AS "column", c.udt_name AS udt
       FROM information_schema.columns c
       JOIN information_schema.tables t
         ON t.table_schema = c.table_schema AND t.table_name = c.table_name
      WHERE c.table_schema = current_schema() AND t.table_type = 'BASE TABLE'
      ORDER BY c.table_name, c.ordinal_position`,
  );
  const tables = new Map<string, TableInfo>();
  for (const row of rows) {
    if ((EXCLUDED_TABLES as readonly string[]).includes(row.table)) continue;
    const info = tables.get(row.table) ?? { name: row.table, columns: [], hasBytes: false };
    info.columns.push(row.column);
    if (row.udt === 'bytea') info.hasBytes = true;
    tables.set(row.table, info);
  }
  return [...tables.values()];
};

/** Parents before children, from the foreign keys between the given tables. */
export const insertOrder = async (client: RawClient, names: string[]): Promise<string[]> => {
  const edges = await client.$queryRawUnsafe<{ child: string; parent: string }[]>(
    `SELECT child.relname AS child, parent.relname AS parent
       FROM pg_constraint k
       JOIN pg_class child ON child.oid = k.conrelid
       JOIN pg_class parent ON parent.oid = k.confrelid
       JOIN pg_namespace ns ON ns.oid = child.relnamespace
      WHERE k.contype = 'f' AND ns.nspname = current_schema()`,
  );
  const wanted = new Set(names);
  const needs = new Map(names.map((name) => [name, new Set<string>()]));
  for (const edge of edges) {
    if (edge.child === edge.parent || !wanted.has(edge.child) || !wanted.has(edge.parent)) continue;
    needs.get(edge.child)?.add(edge.parent);
  }
  const order: string[] = [];
  const done = new Set<string>();
  while (order.length < names.length) {
    const ready = names.filter(
      (name) => !done.has(name) && [...(needs.get(name) ?? [])].every((parent) => done.has(parent)),
    );
    if (ready.length === 0) {
      throw new Error(
        `Foreign keys form a cycle between: ${names.filter((n) => !done.has(n)).join(', ')}`,
      );
    }
    for (const name of ready.sort()) {
      order.push(name);
      done.add(name);
    }
  }
  return order;
};

/**
 * Reads every covered table. Run it inside a REPEATABLE READ transaction so
 * all tables come from one moment. Tables holding files are read in small
 * pages to keep memory flat.
 */
export const dumpTables = async (client: RawClient) => {
  const tables = await backupTables(client);
  const parts: string[] = [];
  const counts: Record<string, number> = {};
  for (const table of tables) {
    const filter = ROW_FILTERS[table.name] ? `WHERE ${ROW_FILTERS[table.name]}` : '';
    const pageSize = table.hasBytes ? 25 : 5000;
    const order = table.columns.includes('id') ? 'ORDER BY "id"' : '';
    const pages: string[] = [];
    let total = 0;
    for (let offset = 0; ; offset += pageSize) {
      const [row] = await client.$queryRawUnsafe<{ rows: string | null; n: number }[]>(
        `SELECT json_agg(t)::text AS rows, count(*)::int AS n
           FROM (SELECT * FROM ${quote(table.name)} ${filter} ${order} LIMIT ${pageSize} OFFSET ${offset}) t`,
      );
      const n = row?.n ?? 0;
      if (n > 0 && row?.rows) pages.push(row.rows.slice(1, -1));
      total += n;
      if (n < pageSize) break;
    }
    counts[table.name] = total;
    parts.push(`${JSON.stringify(table.name)}:[${pages.filter(Boolean).join(',')}]`);
  }
  let migration: string | null = null;
  try {
    const [latest] = await client.$queryRawUnsafe<{ name: string }[]>(
      `SELECT migration_name AS name FROM "_prisma_migrations"
        WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`,
    );
    migration = latest?.name ?? null;
  } catch {
    migration = null;
  }
  return { tablesJson: `{${parts.join(',')}}`, counts, migration };
};

/** The downloadable file: gzipped JSON, with its SHA-256 for checking copies. */
export const encodeBackup = (
  meta: Omit<BackupDocument, 'format' | 'version' | 'tables' | 'counts' | 'migration'>,
  dump: Awaited<ReturnType<typeof dumpTables>>,
) => {
  const head = JSON.stringify({
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    ...meta,
    migration: dump.migration,
    counts: dump.counts,
  });
  const json = `${head.slice(0, -1)},"tables":${dump.tablesJson}}`;
  const data = gzipSync(Buffer.from(json, 'utf8'), { level: 6 });
  return { data, sha256: createHash('sha256').update(data).digest('hex') };
};

export const decodeBackup = (file: Uint8Array): BackupDocument => {
  let document: BackupDocument;
  try {
    document = JSON.parse(gunzipSync(file).toString('utf8')) as BackupDocument;
  } catch {
    throw new Error('This is not a readable backup file (expected gzipped JSON).');
  }
  if (document.format !== BACKUP_FORMAT || typeof document.tables !== 'object') {
    throw new Error('This file is not a school records backup.');
  }
  if (document.version > BACKUP_VERSION) {
    throw new Error(
      `This backup was made by a newer version (format ${document.version}). Update the app first.`,
    );
  }
  return document;
};

/**
 * Writes a backup into the database, in one transaction (pass the
 * transaction client). With `wipe`, every covered table is emptied first;
 * without it, the tables must already be empty.
 */
export const restoreTables = async (
  client: RawClient,
  document: BackupDocument,
  options: { wipe: boolean },
) => {
  const tables = await backupTables(client);
  const columnsOf = new Map(tables.map((table) => [table.name, table]));
  const names = Object.keys(document.tables).filter((name) => columnsOf.has(name));
  const skipped = Object.keys(document.tables).filter((name) => !columnsOf.has(name));

  if (options.wipe) {
    const all = tables.map((table) => quote(table.name)).join(', ');
    // Live sign-ins and tokens point at users that are about to be replaced.
    const transient = [
      'sessions',
      'mfa_challenges',
      'password_reset_tokens',
      'guardian_tokens',
      'whatsapp_link_codes',
    ];
    const existing = await client.$queryRawUnsafe<{ name: string }[]>(
      `SELECT table_name AS name FROM information_schema.tables
        WHERE table_schema = current_schema() AND table_name = ANY($1::text[])`,
      transient,
    );
    const extra = existing.map((row) => `, ${quote(row.name)}`).join('');
    await client.$executeRawUnsafe(`TRUNCATE ${all}${extra} CASCADE`);
  } else {
    for (const name of names) {
      const [row] = await client.$queryRawUnsafe<{ n: number }[]>(
        `SELECT count(*)::int AS n FROM ${quote(name)}`,
      );
      if ((row?.n ?? 0) > 0) {
        throw new Error(
          `Table ${name} is not empty. Restore into an empty database, or pass --wipe.`,
        );
      }
    }
  }

  const restored: Record<string, number> = {};
  for (const name of await insertOrder(client, names)) {
    const rows = document.tables[name] ?? [];
    const table = columnsOf.get(name) as TableInfo;
    const present = new Set(rows.flatMap((row) => Object.keys(row)));
    const columns = table.columns
      .filter((column) => present.has(column))
      .map(quote)
      .join(', ');
    const batch = table.hasBytes ? 10 : 500;
    for (let index = 0; index < rows.length; index += batch) {
      await client.$executeRawUnsafe(
        `INSERT INTO ${quote(name)} (${columns})
         SELECT ${columns} FROM json_populate_recordset(NULL::${quote(name)}, $1::json)`,
        JSON.stringify(rows.slice(index, index + batch)),
      );
    }
    restored[name] = rows.length;
  }
  return { restored, skipped };
};
