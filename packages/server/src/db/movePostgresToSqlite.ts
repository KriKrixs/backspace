import { closeSync, linkSync, lstatSync, mkdtempSync, openSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import postgres from 'postgres';
import { postgresMigrations, quoteIdentifier, sqliteMigrations, type TableCount } from './databaseMove.js';
import { readPostgresMigrationNames } from './migratePostgres.js';
import { migrateSchema } from './migrateSchema.js';

const batchSize = 128;
type Cell = string | number | bigint | null;
type Source = postgres.TransactionSql<{ bigint: bigint }>;

function ensureNewFile(path: string): void {
  for (const candidate of [path, `${path}-wal`, `${path}-shm`, `${path}-journal`]) {
    if (lstatSync(candidate, { throwIfNoEntry: false })) {
      throw new Error(`The SQLite destination or a journal already exists at ${candidate}. Choose a new path`);
    }
  }
}

async function copyTable(source: Source, target: Database.Database, table: string): Promise<TableCount> {
  const sourceColumns = await source<{ name: string }[]>`
    SELECT column_name AS name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ${table}
  `;
  const targetColumns = target.prepare('SELECT name FROM pragma_table_xinfo(?)').all(table) as { name: string }[];
  const sourceNames = new Set(sourceColumns.map(({ name }) => name));
  if (sourceColumns.length !== targetColumns.length || targetColumns.some(({ name }) => !sourceNames.has(name))) {
    throw new Error(`PostgreSQL and SQLite columns differ in ${table}`);
  }

  const tableName = quoteIdentifier(table);
  const fields = targetColumns.map(({ name }) => quoteIdentifier(name)).join(', ');
  const placeholders = targetColumns.map(() => '?').join(', ');
  const insert = target.prepare<Cell[], Cell[]>(
    `INSERT INTO ${tableName} (${fields}) VALUES (${placeholders}) RETURNING ${fields}`,
  ).raw().safeIntegers();
  const batches = source.unsafe<Record<string, Cell>[]>(`SELECT ${fields} FROM public.${tableName}`).values().cursor(batchSize);
  let rows = 0;
  for await (const batch of batches) {
    for (const values of batch) {
      const actual = insert.get(...values);
      if (!actual || actual.some((value, i) => value !== values[i])) {
        throw new Error(`SQLite values differ from PostgreSQL in ${table}`);
      }
      rows++;
    }
  }

  const [sourceTotal] = await source<{ count: bigint }[]>`
    SELECT count(*) AS count FROM public.${source(table)}
  `;
  const { count: targetCount } = target.prepare(`SELECT count(*) AS count FROM ${tableName}`).safeIntegers().get() as {
    count: bigint;
  };
  if (sourceTotal?.count !== BigInt(rows) || targetCount !== sourceTotal.count) {
    throw new Error(`Row count verification failed for ${table}`);
  }
  return { table, rows };
}

async function copyDatabase(source: Source, target: Database.Database): Promise<TableCount[]> {
  const [metadata] = await source<{ history: string | null }[]>`
    SELECT to_regclass('public.backspace_migrations') AS history
  `;
  if (!metadata?.history) throw new Error('The PostgreSQL source is missing the Backspace migration history');
  const applied = await source<{ name: string }[]>`
    SELECT name FROM public.backspace_migrations ORDER BY name
  `;
  const expected = readPostgresMigrationNames(postgresMigrations);
  if (applied.length !== expected.length || applied.some(({ name }, i) => name !== expected[i])) {
    throw new Error('The PostgreSQL source and this Backspace release must have the same schema version');
  }

  const sourceTables = await source<{ name: string }[]>`
    SELECT table_name AS name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'backspace_migrations'
  `;
  const targetTables = target.prepare(`
    SELECT name FROM sqlite_schema WHERE type = 'table'
      AND name NOT GLOB 'sqlite_*' AND name <> '__drizzle_migrations' ORDER BY name
  `).all() as { name: string }[];
  const sourceNames = new Set(sourceTables.map(({ name }) => name));
  if (sourceTables.length !== targetTables.length || targetTables.some(({ name }) => !sourceNames.has(name))) {
    throw new Error('PostgreSQL and SQLite tables differ');
  }

  const counts: TableCount[] = [];
  for (const { name } of targetTables) counts.push(await copyTable(source, target, name));
  return counts;
}

export async function movePostgresToSqlite(
  databaseUrl: string,
  targetPath: string,
  dryRun: boolean,
): Promise<TableCount[]> {
  const destination = resolve(targetPath);
  ensureNewFile(destination);
  // Real moves prepare the file on the destination filesystem so it can be
  // published atomically. A dry run only uses the system temporary directory.
  const tempDir = mkdtempSync(join(dryRun ? tmpdir() : dirname(destination), '.backspace-move-'));
  const tempPath = join(tempDir, 'backspace.db');
  try {
    closeSync(openSync(tempPath, 'wx', 0o600));
    const target = new Database(tempPath, { fileMustExist: true });
    let counts: TableCount[];
    try {
      migrateSchema(target, sqliteMigrations);
      target.pragma('foreign_keys = ON');
      target.exec('BEGIN');
      target.pragma('defer_foreign_keys = ON');
      const source = postgres(databaseUrl, { max: 1, connect_timeout: 5, types: { bigint: postgres.BigInt } });
      try {
        counts = await source.begin('isolation level repeatable read read only', tx => copyDatabase(tx, target));
      } finally {
        await source.end({ timeout: 1 });
      }
      const violation = target.prepare('SELECT "table" FROM pragma_foreign_key_check LIMIT 1')
        .get() as { table: string } | undefined;
      if (violation) throw new Error(`SQLite foreign key verification failed in ${violation.table}`);
      target.exec('COMMIT');
    } finally {
      target.close();
    }

    if (!dryRun) {
      ensureNewFile(destination);
      // A hard link publishes the closed SQLite file and fails if another
      // process has created the destination since the check above.
      linkSync(tempPath, destination);
    }
    return counts;
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}
