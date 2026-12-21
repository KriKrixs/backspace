import { config } from '../config.js';
import { getSqliteForBackup } from '../db/index.js';
import { createSnapshot, pruneSnapshots } from './backup.js';

let timer: ReturnType<typeof setInterval> | null = null;

export function startBackupWorker(): void {
  const backup = config.sqliteBackup;
  if (!backup) return;
  if (backup.disabled) {
    console.log('[sqlite backup] scheduled worker disabled via BACKUP_DISABLED');
    return;
  }
  if (timer) return;
  const intervalMs = backup.intervalHours * 60 * 60 * 1000;
  timer = setInterval(() => {
    try {
      const snap = createSnapshot(getSqliteForBackup(), 'scheduled');
      pruneSnapshots();
      console.log(`[sqlite backup] scheduled snapshot written: ${snap}`);
    } catch (err) {
      console.error(`[sqlite backup] scheduled snapshot failed: ${(err as Error).message}`);
    }
  }, intervalMs);
  // Do not keep the event loop alive solely for backups.
  if (typeof timer.unref === 'function') timer.unref();
  console.log(`[sqlite backup] scheduled worker started (every ${backup.intervalHours}h)`);
}

export function stopBackupWorker(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
