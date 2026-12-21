import { sql, type SQLWrapper } from 'drizzle-orm';
import { config } from '../config.js';

export function greaterOf(a: SQLWrapper, b: SQLWrapper) {
  return config.databaseUrl ? sql`greatest(${a}, ${b})` : sql`max(${a}, ${b})`;
}

// Only used with static column names and path segments from application code.
export function jsonValid(column: string): string {
  return config.databaseUrl ? `${column} IS JSON` : `json_valid(${column})`;
}

export function jsonField(column: string, ...path: string[]): string {
  const value = config.databaseUrl
    ? `CAST(${column} AS json) #>> '{${path.join(',')}}'`
    : `json_extract(${column}, '$.${path.join('.')}')`;
  return `(CASE WHEN ${jsonValid(column)} THEN ${value} END)`;
}

export function jsonArrayValues(): string {
  return config.databaseUrl
    ? 'SELECT value FROM json_array_elements_text(CAST(CAST(? AS text) AS json))'
    : 'SELECT value FROM json_each(?)';
}
