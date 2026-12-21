import { resolve } from 'node:path';

export const sqliteMigrations = resolve(import.meta.dirname, '../../drizzle');
export const postgresMigrations = resolve(import.meta.dirname, '../../drizzle-postgres');

export interface TableCount {
  table: string;
  rows: number;
}

export function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}
