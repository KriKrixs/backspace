import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { createSnapshot, pruneSnapshots, state } = vi.hoisted(() => ({
  createSnapshot: vi.fn(() => '/tmp/snap-scheduled.db'),
  pruneSnapshots: vi.fn(),
  state: { disabled: false, postgres: false },
}));

vi.mock('./backup.js', () => ({ createSnapshot, pruneSnapshots }));
vi.mock('../db/index.js', () => ({ getSqliteForBackup: () => ({}) }));
vi.mock('../config.js', () => ({
  config: {
    get sqliteBackup() {
      return state.postgres ? undefined : { disabled: state.disabled, intervalHours: 1 };
    },
  },
}));

import { startBackupWorker, stopBackupWorker } from './backupWorker.js';

beforeEach(() => { vi.useFakeTimers(); createSnapshot.mockClear(); pruneSnapshots.mockClear(); state.disabled = false; state.postgres = false; });
afterEach(() => { stopBackupWorker(); vi.useRealTimers(); });

describe('backupWorker', () => {
  it('snapshots on each interval tick', () => {
    startBackupWorker();
    vi.advanceTimersByTime(60 * 60 * 1000); // 1h
    expect(createSnapshot).toHaveBeenCalledWith(expect.anything(), 'scheduled');
    expect(pruneSnapshots).toHaveBeenCalledOnce();
  });

  it('does not schedule SQLite backups on PostgreSQL', () => {
    state.postgres = true;
    startBackupWorker();
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(createSnapshot).not.toHaveBeenCalled();
    expect(pruneSnapshots).not.toHaveBeenCalled();
  });

  it('does nothing when disabled', () => {
    state.disabled = true;
    startBackupWorker();
    vi.advanceTimersByTime(60 * 60 * 1000);
    expect(createSnapshot).not.toHaveBeenCalled();
  });
});
