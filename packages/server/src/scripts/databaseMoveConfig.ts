import { resolve } from 'node:path';
import { config as dotenv } from 'dotenv';

export function loadDatabaseMoveConfig(): { databaseUrl: string; defaultSqlitePath: string } {
  const root = resolve(import.meta.dirname, '../../../..');
  dotenv({ path: resolve(root, '.env'), quiet: true });
  const databaseUrl = process.env.DATABASE_URL?.trim();
  const url = databaseUrl && URL.canParse(databaseUrl) ? new URL(databaseUrl) : undefined;
  if (!url || !['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || url.pathname.length < 2) {
    throw new Error('Set DATABASE_URL to a PostgreSQL connection URL with a host and database name');
  }
  return {
    databaseUrl: url.href,
    defaultSqlitePath: process.env.DB_PATH ?? resolve(root, 'data/backspace.db'),
  };
}
