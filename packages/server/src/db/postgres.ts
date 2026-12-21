import { MessageChannel, receiveMessageOnPort, Worker } from 'node:worker_threads';
import type Database from 'better-sqlite3';
import type { RawDatabase, Statement } from './connection.js';

export type Operation = 'rows' | 'values' | 'run' | 'exec' | 'close';
export interface Request {
  operation: Operation;
  sql: string;
  params: unknown[];
  ready: Int32Array;
}

export type Response =
  | { ok: true; rows: unknown[]; changes: number }
  | { ok: false; message: string; code?: string };

// Drizzle's synchronous SQLite query builder emits positional question marks.
// Keep literals, quoted identifiers and comments intact, and preserve SQLite's
// ASCII-insensitive LIKE with no default escape character.
export function postgresSql(sql: string): string {
  let parameter = 0;
  return sql.replace(
    /--[^\n]*|\/\*[\s\S]*?\*\/|\bon conflict\s*\(("[\w]+"\."[\w]+"(?:\s*,\s*"[\w]+"\."[\w]+")*)\)|"(?:[^"]|"")*"|\bLIKE\s+(\?|'(?:[^']|'')*')|'(?:[^']|'')*'|\?/gi,
    (token: string, conflictColumns?: string, pattern?: string) => {
      // SQLite Drizzle qualifies conflict targets with the table name.
      if (conflictColumns !== undefined) {
        return `ON CONFLICT (${conflictColumns.replace(/"\w+"\./g, '')})`;
      }
      if (pattern !== undefined) {
        const operand = pattern === '?' ? `$${++parameter}` : pattern;
        return `ILIKE ${operand} ESCAPE ''`;
      }
      return token === '?' ? `$${++parameter}` : token;
    },
  );
}

// Only source runs need tsx. The bootstrap also works on Node versions
// without native TypeScript loading in workers.
const workerBootstrap = `
  const { workerData } = require('node:worker_threads');
  const { entry, loader, port } = workerData;
  const start = loader
    ? import(loader).then(({ tsImport }) => tsImport(entry, loader))
    : import(entry);
  start.catch(() => {
    port.on('message', ({ ready }) => {
      port.postMessage({ ok: false, message: 'Could not load the PostgreSQL worker' });
      Atomics.store(ready, 0, 1);
      Atomics.notify(ready, 0);
    });
  });
`;

/**
 * The worker owns the socket while the caller waits, so raw statements and
 * the ORM share one session and existing transaction callbacks stay synchronous.
 */
export class PostgresDatabase implements RawDatabase {
  private readonly port: MessageChannel['port1'];
  private readonly worker: Worker;
  private depth = 0;
  private closed = false;

  constructor(url: string) {
    const { port1, port2 } = new MessageChannel();
    this.port = port1;
    const source = import.meta.url.endsWith('.ts');
    this.worker = new Worker(workerBootstrap, {
      eval: true,
      execArgv: [],
      transferList: [port2],
      workerData: {
        port: port2,
        url,
        entry: new URL(source ? './postgresWorker.ts' : './postgresWorker.js', import.meta.url).href,
        loader: source ? import.meta.resolve('tsx/esm/api') : undefined,
      },
    });
    this.worker.on('error', () => this.dispose());
    this.worker.unref();
    this.port.unref();
  }

  private send(operation: Operation, sql = '', params: unknown[] = []): Extract<Response, { ok: true }> {
    if (this.closed) throw new Error('PostgreSQL connection is closed');
    const ready = new Int32Array(new SharedArrayBuffer(Int32Array.BYTES_PER_ELEMENT));
    this.port.postMessage({ operation, sql, params, ready } satisfies Request);
    if (Atomics.wait(ready, 0, 0, 35_000) === 'timed-out') {
      this.dispose();
      throw new Error('PostgreSQL worker did not respond within 35 seconds');
    }
    const response = receiveMessageOnPort(this.port)?.message as Response | undefined;
    if (!response) {
      this.dispose();
      throw new Error('PostgreSQL worker returned no response');
    }
    if (!response.ok) throw Object.assign(new Error(response.message), { code: response.code });
    return response;
  }

  prepare(source: string): Statement {
    const sql = postgresSql(source);
    const statement = (operation: 'rows' | 'values'): Statement => ({
      all: (...params) => this.send(operation, sql, params).rows,
      get: (...params) => this.send(operation, sql, params).rows[0],
      run: (...params) => ({
        changes: this.send('run', sql, params).changes,
        lastInsertRowid: 0,
      } satisfies Database.RunResult),
      raw: () => statement('values'),
    });
    return statement('rows');
  }

  exec(sql: string): void {
    this.send('exec', sql);
  }

  transaction<Args extends unknown[], Result>(callback: (...args: Args) => Result) {
    const run = (...args: Args): Result => {
      const depth = this.depth;
      const savepoint = `backspace_${depth}`;
      this.exec(depth === 0 ? 'BEGIN' : `SAVEPOINT ${savepoint}`);
      this.depth++;
      try {
        const result = callback(...args);
        this.exec(depth === 0 ? 'COMMIT' : `RELEASE SAVEPOINT ${savepoint}`);
        return result;
      } catch (error) {
        try {
          if (depth === 0) this.exec('ROLLBACK');
          else this.exec(`ROLLBACK TO SAVEPOINT ${savepoint}; RELEASE SAVEPOINT ${savepoint}`);
        } catch {
          this.dispose();
        }
        throw error;
      } finally {
        this.depth--;
      }
    };
    return Object.assign(run, { deferred: run, immediate: run, exclusive: run });
  }

  close(): void {
    if (this.closed) return;
    try {
      this.send('close');
    } finally {
      this.dispose();
    }
  }

  private dispose(): void {
    this.closed = true;
    this.port.close();
    void this.worker.terminate();
  }
}
