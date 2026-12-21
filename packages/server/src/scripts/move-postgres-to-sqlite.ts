import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { loadDatabaseMoveConfig } from './databaseMoveConfig.js';
import { movePostgresToSqlite } from '../db/movePostgresToSqlite.js';

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      target: { type: 'string' },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log('Usage: db:move-to-sqlite [--target <sqlite-file>] [--dry-run]');
    console.log('Set DATABASE_URL to the source PostgreSQL database. The new SQLite file defaults to DB_PATH.');
    return;
  }
  const { databaseUrl, defaultSqlitePath } = loadDatabaseMoveConfig();
  const dryRun = values['dry-run'] ?? false;
  const destination = resolve(values.target ?? defaultSqlitePath);
  const counts = await movePostgresToSqlite(databaseUrl, destination, dryRun);
  for (const { table, rows } of counts) console.log(`${table}: ${rows}`);
  const rows = counts.reduce((total, table) => total + table.rows, 0);
  console.log(dryRun
    ? `Dry run verified ${rows} rows across ${counts.length} tables. No destination file was created.`
    : `Moved and verified ${rows} rows across ${counts.length} tables in ${destination}.`);
}

main().catch((error: unknown) => {
  console.error(`Database move failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
