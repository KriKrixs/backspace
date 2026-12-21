import type Database from 'better-sqlite3';

export interface Statement {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): Pick<Database.RunResult, 'changes'>;
  raw(): Statement;
}

export interface RawDatabase {
  prepare(sql: string): Statement;
  transaction<Args extends unknown[], Result>(
    callback: (...args: Args) => Result,
  ): (...args: Args) => Result;
}
