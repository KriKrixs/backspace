import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import postgres from 'postgres';
import { expect, test } from 'vitest';
import { migrateSchema } from './migrateSchema.js';

const exec = promisify(execFile);
const server = resolve(import.meta.dirname, '../..');
const testUrl = process.env.POSTGRES_TEST_URL;

test.skipIf(!testUrl)('moves a database in both directions through the CLI', async () => {
  const name = `backspace_move_${randomUUID().replaceAll('-', '')}`;
  const admin = postgres(testUrl!, { max: 1 });
  const url = new URL(testUrl!);
  url.pathname = `/${name}`;
  const tmp = mkdtempSync(join(tmpdir(), 'backspace-move-test-'));
  const sourcePath = join(tmp, 'source.sqlite');
  const migrations = join(server, 'drizzle');
  const previousMigrations = join(tmp, 'drizzle');
  const source = new Database(sourcePath);
  const target = postgres(url.href, { max: 1 });
  const move = (...flags: string[]) => exec(process.execPath, [
    '--import', 'tsx/esm', 'src/scripts/move-sqlite-to-postgres.ts', '--source', sourcePath, ...flags,
  ], { cwd: server, env: { ...process.env, DATABASE_URL: url.href } });
  const restoredPath = join(tmp, 'restored.sqlite');
  const restore = (...flags: string[]) => exec(process.execPath, [
    '--import', 'tsx/esm', 'src/scripts/move-postgres-to-sqlite.ts', '--target', restoredPath, ...flags,
  ], { cwd: server, env: { ...process.env, DATABASE_URL: url.href } });
  const targetTables = () => target`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public'
  `;

  let created = false;
  try {
    source.pragma('journal_mode = WAL');
    const journal = JSON.parse(readFileSync(join(migrations, 'meta/_journal.json'), 'utf8')) as {
      entries: { tag: string }[];
    };
    journal.entries.pop();
    mkdirSync(join(previousMigrations, 'meta'), { recursive: true });
    writeFileSync(join(previousMigrations, 'meta/_journal.json'), JSON.stringify(journal));
    for (const { tag } of journal.entries) {
      copyFileSync(join(migrations, `${tag}.sql`), join(previousMigrations, `${tag}.sql`));
    }
    migrateSchema(source, previousMigrations);
    source.exec(`
      INSERT INTO instance_settings (id, updated_at, worker_id, instance_id) VALUES (1, 100, 42, 'original-instance');
      INSERT INTO users (id, username, password_hash, created_at) VALUES ('1', 'author', 'test-hash', 100);
      INSERT INTO spaces (id, name, owner_id, invite_code, created_at) VALUES ('2', 'Space', '1', 'invite', 100);
      INSERT INTO channels (id, space_id, name, type, created_at) VALUES ('3', '2', 'general', 'text', 100);
    `);
    const first = 9007199254740993n;
    const last = first + 129n;
    const insert = source.prepare('INSERT INTO messages (id, channel_id, user_id, content, created_at, reply_to_id) VALUES (?, ?, ?, ?, ?, ?)');
    source.transaction(() => {
      source.pragma('defer_foreign_keys = ON');
      for (let id = first; id <= last; id++) {
        const reply = id === first ? last.toString() : id === last ? first.toString() : null;
        insert.run(id.toString(), '3', '1', "It's a message with emoji 🐘", id, reply);
      }
    })();

    source.prepare(`
      INSERT INTO attachments (id, message_id, filename, original_name, mimetype, size, duration, created_at)
      VALUES ('attachment', ?, 'example.mp4', 'example.mp4', 'video/mp4', 1000, 1.25, 100)
    `).run(first.toString());

    await admin`CREATE DATABASE ${admin(name)}`;
    created = true;
    const dryRun = await move('--dry-run');
    expect(dryRun.stdout).toContain('Dry run verified 135 rows');
    expect(await targetTables()).toHaveLength(0);

    source.pragma('foreign_keys = OFF');
    source.prepare("UPDATE messages SET reply_to_id = '999' WHERE id = ?").run(first.toString());
    await expect(move()).rejects.toMatchObject({ stderr: expect.stringContaining('foreign key constraint') });
    expect(await targetTables()).toHaveLength(0);
    source.prepare('UPDATE messages SET reply_to_id = ? WHERE id = ?').run(last.toString(), first.toString());
    source.pragma('foreign_keys = ON');

    const applied = await move();
    expect(applied.stdout).toContain('Moved and verified 135 rows');
    expect(await target`SELECT worker_id, instance_id FROM instance_settings`)
      .toEqual([{ worker_id: '42', instance_id: 'original-instance' }]);
    expect(await target`SELECT created_at, reply_to_id, content FROM messages WHERE id = ${first.toString()}`)
      .toEqual([{ created_at: first.toString(), reply_to_id: last.toString(), content: "It's a message with emoji 🐘" }]);
    expect(await target`SELECT conname FROM pg_constraint WHERE contype = 'f' AND condeferrable`).toHaveLength(0);
    await expect(move()).rejects.toMatchObject({ stderr: expect.stringContaining('empty public schema') });
    expect(source.prepare('SELECT count(*) AS count FROM messages').get()).toEqual({ count: 130 });
    expect(await target`SELECT count(*) FROM messages`).toEqual([{ count: '130' }]);
    expect(await target`SELECT owner_mentionable FROM spaces`).toEqual([{ owner_mentionable: '0' }]);
    expect(source.prepare("SELECT name FROM pragma_table_info('spaces') WHERE name = 'owner_mentionable'").get())
      .toBeUndefined();

    const restoreDryRun = await restore('--dry-run');
    expect(restoreDryRun.stdout).toContain('Dry run verified 135 rows');
    expect(existsSync(restoredPath)).toBe(false);

    await target`ALTER TABLE messages ADD COLUMN migration_test_extra text`;
    await expect(restore()).rejects.toMatchObject({ stderr: expect.stringContaining('columns differ in messages') });
    expect(existsSync(restoredPath)).toBe(false);
    await target`ALTER TABLE messages DROP COLUMN migration_test_extra`;

    const restored = await restore();
    expect(restored.stdout).toContain('Moved and verified 135 rows');
    await expect(restore()).rejects.toMatchObject({ stderr: expect.stringContaining('already exists') });
    const copied = new Database(restoredPath, { readonly: true, fileMustExist: true });
    try {
      expect(copied.prepare('SELECT worker_id, instance_id FROM instance_settings').get())
        .toEqual({ worker_id: 42, instance_id: 'original-instance' });
      expect(copied.prepare('SELECT created_at, reply_to_id, content FROM messages WHERE id = ?')
        .safeIntegers().get(first.toString()))
        .toEqual({ created_at: first, reply_to_id: last.toString(), content: "It's a message with emoji 🐘" });
      expect(copied.prepare('SELECT count(*) AS count FROM messages').get()).toEqual({ count: 130 });
      expect(copied.prepare('SELECT message_id, duration FROM attachments').get())
        .toEqual({ message_id: first.toString(), duration: 1.25 });
      expect(copied.pragma('foreign_key_check')).toEqual([]);
      expect(copied.prepare('SELECT count(*) AS count FROM __drizzle_migrations').get())
        .toEqual({ count: journal.entries.length + 1 });
    } finally {
      copied.close();
    }
    expect(await target`SELECT count(*) FROM messages`).toEqual([{ count: '130' }]);
  } finally {
    source.close();
    rmSync(tmp, { recursive: true, force: true });
    await target.end();
    try {
      if (created) await admin`DROP DATABASE ${admin(name)}`;
    } finally {
      await admin.end();
    }
  }
}, 30_000);
