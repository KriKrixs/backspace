import { parseArgs } from 'node:util';
import { loadDatabaseMoveConfig } from './databaseMoveConfig.js';
import { moveSqliteToPostgres } from '../db/moveSqliteToPostgres.js';

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      source: { type: 'string' },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log('Usage: db:move-to-postgres [--source <sqlite-file>] [--dry-run]');
    console.log('Set DATABASE_URL to a fresh PostgreSQL database. The source defaults to DB_PATH.');
    return;
  }
  const { databaseUrl, defaultSqlitePath } = loadDatabaseMoveConfig();
  const dryRun = values['dry-run'] ?? false;
  const source = values.source ?? defaultSqlitePath;
  const counts = await moveSqliteToPostgres(source, databaseUrl, dryRun);
  for (const { table, rows } of counts) console.log(`${table}: ${rows}`);
  const rows = counts.reduce((total, table) => total + table.rows, 0);
  console.log(dryRun
    ? `Dry run verified ${rows} rows across ${counts.length} tables. PostgreSQL changes were rolled back.`
    : `Moved and verified ${rows} rows across ${counts.length} tables.`);
}

main().catch((error: unknown) => {
  console.error(`Database move failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
