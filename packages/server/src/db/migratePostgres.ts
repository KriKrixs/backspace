import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PostgresDatabase } from './postgres.js';

export function readPostgresMigrationNames(folder: string): string[] {
  const migrations = readdirSync(folder).filter(name => /^\d{4}_.+\.sql$/.test(name)).sort();
  if (migrations.length === 0) throw new Error('No PostgreSQL migrations found');
  return migrations;
}

export function migratePostgres(db: PostgresDatabase, folder: string): void {
  const migrations = readPostgresMigrationNames(folder);

  db.transaction(() => {
    db.exec('CREATE TABLE IF NOT EXISTS backspace_migrations (name text COLLATE "C" PRIMARY KEY)');
    const applied = db.prepare('SELECT name FROM backspace_migrations ORDER BY name').all() as { name: string }[];
    if (applied.some(({ name }, index) => name !== migrations[index])) {
      throw new Error('PostgreSQL migration history does not match this Backspace version');
    }
    const record = db.prepare('INSERT INTO backspace_migrations (name) VALUES (?)');
    for (const name of migrations.slice(applied.length)) {
      db.exec(readFileSync(join(folder, name), 'utf8'));
      record.run(name);
    }
  })();
}
