import Database from 'better-sqlite3';
import { config } from '../config.js';
import { createSnapshot, pruneSnapshots } from '../utils/backup.js';

// Standalone manual-snapshot CLI (run via `./sqlite-backup.sh` → docker exec). Unlike the
// scheduled worker and the pre-migration hook (which run inside the server process
// where initDatabase() already ran), this is a FRESH node process — getRawDb() would
// be undefined here. Open our own handle. VACUUM INTO takes a consistent read snapshot,
// so this is safe to run concurrently with the live server on the same WAL database.
if (config.databaseUrl) {
  console.error('SQLite backup requires the SQLite backend. Use PostgreSQL backup tooling for this instance.');
  process.exitCode = 1;
} else {
  const db = new Database(config.dbPath, { fileMustExist: true });
  try {
    const snapshot = createSnapshot(db, 'manual');
    pruneSnapshots();
    console.log(`Manual SQLite backup written: ${snapshot}`);
  } finally {
    db.close();
  }
}
