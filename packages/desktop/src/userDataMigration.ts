import fs from 'fs';
import path from 'path';

export type ImportResult =
  | { kind: 'no-op'; reason: 'no-legacy-profile' | 'already-populated' }
  | { kind: 'imported'; from: string; to: string }
  /** The profile was left untouched: the caller runs on `from` until a later launch succeeds. */
  | { kind: 'deferred'; from: string; reason: 'in-use' | 'copy-failed'; error?: Error };

export interface ImportOptions {
  /** Where this app keeps its profile. */
  newDir: string;
  /** Profiles of earlier app names, most recent name first. */
  legacyDirs: readonly string[];
}

/**
 * Rebuilt by Chromium on demand, or tied to the process that wrote them. Lock
 * files must not follow the profile, or the copy would look like it is in use.
 */
const NOT_COPIED = new Set([
  'Cache',
  'Code Cache',
  'GPUCache',
  'DawnCache',
  'DawnGraphiteCache',
  'DawnWebGPUCache',
  'ShaderCache',
  'GrShaderCache',
  'Crashpad',
  'SingletonLock',
  'SingletonCookie',
  'SingletonSocket',
  'lockfile',
]);

function isPopulated(dir: string): boolean {
  try {
    return fs.readdirSync(dir).length > 0;
  } catch {
    return false;
  }
}

function lockExists(lock: string): boolean {
  try {
    fs.lstatSync(lock);
    return true;
  } catch {
    return false;
  }
}

/**
 * Whether a running app holds the profile. Chromium marks it with a
 * `SingletonLock` symlink to `<host>-<pid>` on Linux and macOS, which outlives a
 * crash, and on Windows with a `lockfile` the OS removes with its process.
 */
export function isProfileInUse(dir: string): boolean {
  if (lockExists(path.join(dir, 'lockfile'))) return true;
  let target: string;
  try {
    target = fs.readlinkSync(path.join(dir, 'SingletonLock'));
  } catch {
    return false;
  }
  const pid = Number(/-(\d+)$/.exec(target)?.[1]);
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    // EPERM: the process exists and belongs to someone else.
    return (error as NodeJS.ErrnoException).code === 'EPERM';
  }
}

/**
 * Brings the profile of an earlier app name (sessions, settings, instance URL)
 * to `newDir`, once.
 *
 * It copies rather than moves: the original stays usable, so going back to the
 * previous version keeps working. The copy is built beside `newDir` and renamed into place, so an
 * interrupted one is never mistaken for a profile.
 */
export function importLegacyUserData({ newDir, legacyDirs }: ImportOptions): ImportResult {
  if (isPopulated(newDir)) return { kind: 'no-op', reason: 'already-populated' };
  const from = legacyDirs.find(isPopulated);
  if (from === undefined) return { kind: 'no-op', reason: 'no-legacy-profile' };
  if (isProfileInUse(from)) return { kind: 'deferred', from, reason: 'in-use' };

  const staging = `${newDir}.importing`;
  try {
    fs.rmSync(staging, { recursive: true, force: true });
    fs.cpSync(from, staging, {
      recursive: true,
      verbatimSymlinks: true,
      preserveTimestamps: true,
      filter: (source) => !NOT_COPIED.has(path.basename(source)),
    });
    fs.rmSync(newDir, { recursive: true, force: true });
    fs.renameSync(staging, newDir);
    return { kind: 'imported', from, to: newDir };
  } catch (error) {
    try {
      fs.rmSync(staging, { recursive: true, force: true });
    } catch {
      // Best effort: the next attempt clears it first.
    }
    return {
      kind: 'deferred',
      from,
      reason: 'copy-failed',
      error: error instanceof Error ? error : new Error(String(error)),
    };
  }
}
