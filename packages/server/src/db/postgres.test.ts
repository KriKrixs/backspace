import { randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import Fastify from 'fastify';
import postgres from 'postgres';
import { expect, test, vi } from 'vitest';
import { postgresSql } from './postgres.js';

test('converts only SQL placeholders and LIKE operands', () => {
  expect(postgresSql(`SELECT "?", 'it''s a ?', name LIKE ?, tag NOT LIKE 'a\\b%' -- LIKE ?`))
    .toBe(`SELECT "?", 'it''s a ?', name ILIKE $1 ESCAPE '', tag NOT ILIKE 'a\\b%' ESCAPE '' -- LIKE ?`);
  expect(postgresSql('INSERT INTO "table" VALUES (?, ?) on conflict ("table"."id","table"."name") DO NOTHING'))
    .toBe('INSERT INTO "table" VALUES ($1, $2) ON CONFLICT ("id","name") DO NOTHING');
});

const testUrl = process.env.POSTGRES_TEST_URL;

test.skipIf(!testUrl)('runs the app against a fresh PostgreSQL database', async () => {
  const name = `backspace_test_${randomUUID().replaceAll('-', '')}`;
  const admin = postgres(testUrl!, { max: 1 });
  const database = new URL(testUrl!);
  database.pathname = `/${name}`;
  const tmp = mkdtempSync(join(tmpdir(), 'backspace-postgres-'));
  const sqlitePath = join(tmp, 'sqlite', 'backspace.db');
  vi.stubEnv('DATABASE_URL', database.href);
  vi.stubEnv('DB_PATH', sqlitePath);
  vi.stubEnv('UPLOAD_DIR', join(tmp, 'uploads'));

  const app = Fastify();
  let created = false;
  let close: (() => void) | undefined;
  try {
    await admin`CREATE DATABASE ${admin(name)}`;
    created = true;
    const { getDb, getRawDb, closeDatabase, schema } = await import('./index.js');
    close = closeDatabase;
    const db = getDb();
    const settings = () => getDb().select().from(schema.instanceSettings).get();
    const instanceId = settings()?.instanceId;
    expect(instanceId).toBeTruthy();
    expect(existsSync(sqlitePath)).toBe(false);

    const { authRoutes } = await import('../routes/auth.js');
    const { spaceRoutes } = await import('../routes/spaces.js');
    const { messageRoutes } = await import('../routes/messages.js');
    const { searchRoutes } = await import('../routes/search.js');
    const { pinRoutes } = await import('../routes/pins.js');
    const { dmRoutes } = await import('../routes/dm.js');
    const { countChannelUnread } = await import('../ws/channelUnreadCounts.js');
    await app.register(authRoutes);
    await app.register(spaceRoutes);
    await app.register(messageRoutes);
    await app.register(searchRoutes);
    await app.register(pinRoutes);
    await app.register(dmRoutes);

    const register = async (username: string) => {
      const result = await app.inject({
        method: 'POST', url: '/api/auth/register', payload: { username, password: 'test-password-123' },
      });
      expect(result.statusCode, result.body).toBe(201);
      return result.json<{ token: string; user: { id: string } }>();
    };
    const owner = await register('spaceowner');
    const peer = await register('otheruser');
    const headers = { authorization: `Bearer ${owner.token}` };
    const space = await app.inject({
      method: 'POST', url: '/api/spaces', headers, payload: { name: 'PostgreSQL Space' },
    });
    expect(space.statusCode, space.body).toBe(201);
    const spaceId = space.json<{ id: string }>().id;
    const channel = db.select().from(schema.channels).all().find(row => row.name === 'general')!;

    const role = await app.inject({
      method: 'POST', url: `/api/spaces/${spaceId}/roles`, headers, payload: { name: 'Moderator' },
    });
    expect(role.statusCode, role.body).toBe(201);

    const message = await app.inject({
      method: 'POST', url: `/api/channels/${channel.id}/messages`, headers, payload: { content: 'Hello PostgreSQL?' },
    });
    expect(message.statusCode, message.body).toBe(201);
    const messageId = message.json<{ id: string }>().id;
    expect(countChannelUnread(peer.user.id, channel.id, '0')).toBe(1);
    expect(countChannelUnread(peer.user.id, channel.id, messageId)).toBe(0);
    const search = await app.inject({
      method: 'GET', url: `/api/channels/${channel.id}/search?q=postgresql%3F`, headers,
    });
    expect(search.statusCode, search.body).toBe(200);
    expect(search.json<{ totalCount: number }>().totalCount).toBe(1);
    const pin = await app.inject({
      method: 'PUT', url: `/api/channels/${channel.id}/pins/${messageId}`, headers,
    });
    expect(pin.statusCode, pin.body).toBe(200);
    expect(db.select().from(schema.pinReadStates).get()?.channelId).toBe(channel.id);
    const dm = await app.inject({
      method: 'POST', url: '/api/dm', headers, payload: { userId: peer.user.id },
    });
    expect(dm.statusCode, dm.body).toBe(201);

    const dmId = dm.json<{ id: string }>().id;
    const remoteHost = 'peer.test';
    db.update(schema.users).set({ homeInstance: remoteHost, homeUserId: peer.user.id })
      .where(eq(schema.users.id, peer.user.id)).run();
    db.insert(schema.federationMutationLog).values({
      id: 'test-mutation',
      contextId: dmId,
      entityId: dmId,
      mutationType: 'member_add',
      mutatedAt: Date.now(),
      payload: JSON.stringify({ membership: { user: { homeInstance: remoteHost, homeUserId: peer.user.id } } }),
    }).run();
    const { buildSyncResponse } = await import('../routes/federation/handlers/syncPage.js');
    const page = await buildSyncResponse(
      `https://${remoteHost}`, { contextType: 'dm', dmChannelId: null, federatedId: null }, { ts: 0, id: null }, 10,
    );
    expect(page.events).toEqual([expect.objectContaining({ eventType: 'member_add', dmChannelId: dmId })]);

    expect(() => db.transaction((tx) => {
      tx.delete(schema.spaces).run();
      expect(tx.select().from(schema.channels).all()).toHaveLength(0);
      throw new Error('test rollback');
    })).toThrow('test rollback');
    expect(getRawDb().prepare('SELECT count(*) AS count FROM spaces').get()).toEqual({ count: 1 });

    closeDatabase();
    expect(settings()?.instanceId).toBe(instanceId);
    expect(getDb().select().from(schema.messages).get()?.id).toBe(messageId);
  } finally {
    await app.close();
    close?.();
    vi.unstubAllEnvs();
    rmSync(tmp, { recursive: true, force: true });
    try {
      if (created) await admin`DROP DATABASE ${admin(name)}`;
    } finally {
      await admin.end();
    }
  }
}, 20_000);
