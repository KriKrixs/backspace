import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { migratePostgres } from './migratePostgres.js';
import { migrateSchema } from './migrateSchema.js';
import { PostgresDatabase } from './postgres.js';
import { postgresMigrations, quoteIdentifier, sqliteMigrations, type TableCount } from './databaseMove.js';

const batchSize = 128;

interface Column {
  name: string;
  type: string;
}

interface ForeignKey {
  table: string;
  name: string;
}

// Older SQLite databases still have these retired settings columns.
const legacySettings = new Set([
  'voice_bit_migrated', 'thumbnails_backfilled', 'tenor_api_key',
  'profile_attachments_cleaned', 'media_dimensions_backfilled', 'legacy_dm_sync_done',
]);

function upgradeSource(db: Database.Database): void {
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'instance_settings'").get()) {
    throw new Error('The SQLite source is missing the Backspace instance_settings table');
  }
  const journal = JSON.parse(readFileSync(join(sqliteMigrations, 'meta/_journal.json'), 'utf8')) as {
    entries: { when: number }[];
  };
  if (db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = '__drizzle_migrations'").get()) {
    const newest = db.prepare('SELECT max(created_at) AS time FROM __drizzle_migrations').get() as { time: number | null };
    if (newest.time !== null && newest.time > journal.entries.at(-1)!.when) {
      throw new Error('The SQLite source uses a newer schema. Run the mover from a matching or newer Backspace release');
    }
  }
  migrateSchema(db, sqliteMigrations);
}

function comparableValue(value: unknown, column: Column, table: string): string | number | null {
  if (value === null) return null;
  switch (column.type) {
    case 'bigint':
      if (typeof value === 'bigint') return value.toString();
      break;
    case 'double precision':
      if (typeof value === 'number' && Number.isFinite(value)) return value;
      break;
    case 'text':
      if (typeof value === 'string' && !value.includes('\0')) return value;
      break;
  }
  throw new Error(`SQLite value in ${table}.${column.name} cannot be copied as PostgreSQL ${column.type}`);
}

function copyTable(source: Database.Database, target: PostgresDatabase, table: string): TableCount {
  const columns = target.prepare(`
    SELECT column_name AS name, data_type AS type
    FROM information_schema.columns WHERE table_schema = 'public' AND table_name = ?
    ORDER BY ordinal_position
  `).all(table) as Column[];
  const sourceColumns = source.prepare('SELECT name FROM pragma_table_xinfo(?)').all(table) as { name: string }[];
  const targetNames = new Set(columns.map(column => column.name));
  const missing = columns.find(column => !sourceColumns.some(({ name }) => name === column.name));
  const extra = sourceColumns.find(({ name }) => !targetNames.has(name) &&
    !(table === 'instance_settings' && legacySettings.has(name)));
  if (missing || extra) {
    throw new Error(`SQLite and PostgreSQL columns differ in ${table} (${missing?.name ?? extra?.name})`);
  }

  const tableName = quoteIdentifier(table);
  const names = columns.map(column => quoteIdentifier(column.name));
  const projection = names.map((name, i) => columns[i]!.type === 'bigint' ? `CAST(${name} AS text)` : name);
  const tuple = `(${columns.map(() => '?').join(', ')})`;
  const sourceRows = source.prepare<unknown[], unknown[]>(`SELECT ${names.join(', ')} FROM ${tableName}`)
    .raw().safeIntegers().iterate();
  let total = 0;
  let batch: (string | number | null)[][] = [];

  const flush = () => {
    const values = batch.map(() => tuple).join(', ');
    const actual = target.prepare(`
      INSERT INTO ${tableName} (${names.join(', ')}) VALUES ${values}
      RETURNING ${projection.join(', ')}
    `).raw().all(...batch.flat());
    // Compare each batch as a multiset. RETURNING need not preserve row order.
    const expectedRows = batch.map(row => JSON.stringify(row)).sort();
    const actualRows = actual.map(row => JSON.stringify(row)).sort();
    if (actualRows.length !== expectedRows.length || actualRows.some((row, i) => row !== expectedRows[i])) {
      throw new Error(`PostgreSQL values differ from SQLite in ${table}`);
    }
    total += batch.length;
    batch = [];
  };

  for (const row of sourceRows) {
    batch.push(row.map((value, i) => comparableValue(value, columns[i]!, table)));
    if (batch.length === batchSize) flush();
  }
  if (batch.length) flush();

  const { count } = target.prepare(`SELECT count(*) AS count FROM ${tableName}`).get() as { count: number };
  if (count !== total) throw new Error(`Row count verification failed for ${table}`);
  return { table, rows: total };
}

function copyDatabase(source: Database.Database, target: PostgresDatabase): TableCount[] {
  const existing = target.prepare(`
    SELECT relname FROM pg_class WHERE relnamespace = 'public'::regnamespace
      AND relkind IN ('r', 'p', 'f', 'v', 'm', 'S') LIMIT 1
  `).get();
  if (existing) throw new Error('The PostgreSQL destination must have an empty public schema');

  migratePostgres(target, postgresMigrations);
  const tables = (target.prepare(`
    SELECT table_name AS name FROM information_schema.tables
    WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> 'backspace_migrations'
    ORDER BY table_name
  `).all() as { name: string }[]).map(row => row.name);
  const extra = (source.prepare(`
    SELECT name FROM sqlite_schema WHERE type = 'table'
      AND name NOT GLOB 'sqlite_*' AND name <> '__drizzle_migrations'
  `).all() as { name: string }[]).find(({ name }) => !tables.includes(name));
  if (extra) throw new Error(`SQLite table ${extra.name} has no PostgreSQL equivalent`);

  // Deferring foreign keys allows forward references, including message replies.
  // Restore their original behavior before committing the new database.
  const foreignKeys = target.prepare(`
    SELECT conrelid::regclass::text AS "table", conname AS name FROM pg_constraint
    WHERE connamespace = 'public'::regnamespace AND contype = 'f' AND NOT condeferrable
  `).all() as ForeignKey[];
  const alterForeignKey = ({ table, name }: ForeignKey, mode: 'DEFERRABLE' | 'NOT DEFERRABLE') =>
    target.exec(`ALTER TABLE ${table} ALTER CONSTRAINT ${quoteIdentifier(name)} ${mode}`);
  for (const key of foreignKeys) alterForeignKey(key, 'DEFERRABLE');
  target.exec('SET CONSTRAINTS ALL DEFERRED');
  const result = tables.map(table => copyTable(source, target, table));
  target.exec('SET CONSTRAINTS ALL IMMEDIATE');
  for (const key of foreignKeys) alterForeignKey(key, 'NOT DEFERRABLE');
  return result;
}

export async function moveSqliteToPostgres(
  sourcePath: string,
  databaseUrl: string,
  dryRun: boolean,
): Promise<TableCount[]> {
  const tempDir = mkdtempSync(join(tmpdir(), 'backspace-sqlite-move-'));
  const tempPath = join(tempDir, 'source.db');
  try {
    const source = new Database(sourcePath, { readonly: true, fileMustExist: true });
    try {
      await source.backup(tempPath);
    } finally {
      source.close();
    }

    const snapshot = new Database(tempPath, { fileMustExist: true });
    try {
      upgradeSource(snapshot);
      const target = new PostgresDatabase(databaseUrl);
      try {
        let counts: TableCount[] = [];
        const rollback = new Error('Dry run complete');
        try {
          target.transaction(() => {
            counts = copyDatabase(snapshot, target);
            if (dryRun) throw rollback;
          })();
        } catch (error) {
          if (error !== rollback) throw error;
        }
        return counts;
      } finally {
        target.close();
      }
    } finally {
      snapshot.close();
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}
