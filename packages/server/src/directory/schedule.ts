import crypto from 'node:crypto';

/** The UTC calendar day (YYYY-MM-DD) `now` falls on. */
export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Minute of the UTC day this instance pings at, spread by hashing its id.
 *
 * The read is 32 bits wide rather than 16 because 65536 is not a multiple of
 * 1440: a 16-bit read hands the first 736 minutes of the day one extra bucket
 * each, so a fleet pinging on that slot would lean about two percent towards
 * the hours before 12:16 UTC. Over 2^32 the same remainder is 256 values out
 * of four billion, which is nothing.
 */
export function slotMinute(id: string): number {
  const digest = crypto.createHash('sha256').update(id).digest();
  return digest.readUInt32BE(0) % 1440;
}

/** The endpoint is a base URL, so a trailing slash must not double up in the path. */
export function pingUrl(endpoint: string): string {
  return `${endpoint.replace(/\/+$/, '')}/v1/ping`;
}
