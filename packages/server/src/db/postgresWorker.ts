import { workerData, type MessagePort } from 'node:worker_threads';
import postgres from 'postgres';
import type { Request, Response } from './postgres.js';

const { port, url } = workerData as { port: MessagePort; url: string };
let session: postgres.ReservedSql | undefined;
let inTransaction = false;
const client = postgres(url, {
  max: 1,
  max_lifetime: 0,
  idle_timeout: 0,
  connect_timeout: 5,
  fetch_types: true,
  onnotice: () => {},
  onclose: () => { session = undefined; },
  types: {
    // All stored numeric IDs are text. BIGINT backs safe JS numbers such as
    // millisecond timestamps and counts, while SQL still compares IDs at full precision.
    integer: { to: 20, from: [20], parse: Number, serialize: String },
  },
});

async function connect(): Promise<postgres.ReservedSql> {
  const connection = await client.reserve();
  try {
    const [server] = await connection<{ version: number }[]>`
      SELECT current_setting('server_version_num')::integer AS version
    `;
    if (!server || server.version < 160000) throw new Error('Backspace requires PostgreSQL 16 or newer');
    await connection`SET search_path TO public`;
    await connection`SET standard_conforming_strings TO on`;
    await connection`SET statement_timeout TO '25s'`;
    const [lock] = await connection<{ locked: boolean }[]>`
      SELECT pg_try_advisory_lock(92877024, 1) AS locked
    `;
    if (!lock?.locked) throw new Error('This PostgreSQL database is already in use by Backspace');
    return connection;
  } catch (error) {
    await connection.release();
    throw error;
  }
}

async function execute(request: Request): Promise<Response> {
  const empty: Response = { ok: true, rows: [], changes: 0 };
  if (request.operation === 'close') {
    await session?.release();
    await client.end({ timeout: 1 });
    return empty;
  }
  if (!session && inTransaction) {
    if (request.operation === 'exec' && request.sql === 'ROLLBACK') {
      inTransaction = false;
      return empty;
    }
    throw new Error('PostgreSQL connection was lost during a transaction');
  }
  session ??= await connect();
  const query = session.unsafe(request.sql, request.params as postgres.ParameterOrJSON<never>[]);
  if (request.operation === 'exec') {
    const result = await query.simple();
    if (request.sql === 'COMMIT' && result.command !== 'COMMIT') {
      throw new Error('PostgreSQL transaction was rolled back');
    }
    if (request.sql === 'BEGIN') inTransaction = true;
    if (request.sql === 'COMMIT' || request.sql === 'ROLLBACK') inTransaction = false;
    return empty;
  }
  const rows = request.operation === 'values' ? await query.values() : await query;
  return { ok: true, rows: request.operation === 'run' ? [] : [...rows], changes: rows.count ?? 0 };
}

port.on('message', async (request: Request) => {
  let response: Response;
  try {
    response = await execute(request);
  } catch (error) {
    const { message, code } = error as Error & { code?: string };
    response = { ok: false, message, code };
  }
  port.postMessage(response);
  Atomics.store(request.ready, 0, 1);
  Atomics.notify(request.ready, 0);
});
