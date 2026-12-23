import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { importLegacyUserData, isProfileInUse } from './userDataMigration';

let root: string;
let newDir: string;
let legacyDir: string;
let olderDir: string;

function write(dir: string, file: string, content: string): void {
  const full = path.join(dir, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
}

function run() {
  return importLegacyUserData({ newDir, legacyDirs: [legacyDir, olderDir] });
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'peervox-profile-'));
  newDir = path.join(root, 'PeerVox');
  legacyDir = path.join(root, 'Backspace');
  olderDir = path.join(root, '@backspace', 'desktop');
});

afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('importLegacyUserData', () => {
  it('does nothing on a fresh install', () => {
    expect(run()).toEqual({ kind: 'no-op', reason: 'no-legacy-profile' });
    expect(fs.existsSync(newDir)).toBe(false);
  });

  it('copies the profile and leaves the original in place', () => {
    write(legacyDir, 'instance-url.json', '{"url":"https://chat.example.org"}');
    write(legacyDir, 'Local Storage/leveldb/000003.log', 'session');
    expect(run()).toEqual({ kind: 'imported', from: legacyDir, to: newDir });
    expect(fs.readFileSync(path.join(newDir, 'instance-url.json'), 'utf8')).toBe('{"url":"https://chat.example.org"}');
    expect(fs.readFileSync(path.join(newDir, 'Local Storage/leveldb/000003.log'), 'utf8')).toBe('session');
    expect(fs.existsSync(path.join(legacyDir, 'instance-url.json'))).toBe(true);
    expect(fs.readdirSync(root).sort()).toEqual(['Backspace', 'PeerVox']);
  });

  it('leaves caches and a stale lock behind', () => {
    write(legacyDir, 'instance-url.json', '{}');
    write(legacyDir, 'Cache/data_0', 'x');
    fs.symlinkSync('host-999999999', path.join(legacyDir, 'SingletonLock'));
    expect(run().kind).toBe('imported');
    expect(fs.readdirSync(newDir)).toEqual(['instance-url.json']);
  });

  it('runs once: a populated profile is never overwritten', () => {
    write(legacyDir, 'instance-url.json', 'old');
    write(newDir, 'instance-url.json', 'new');
    expect(run()).toEqual({ kind: 'no-op', reason: 'already-populated' });
    expect(fs.readFileSync(path.join(newDir, 'instance-url.json'), 'utf8')).toBe('new');
  });

  it('prefers the most recent legacy name and falls back to the older one', () => {
    write(olderDir, 'instance-url.json', 'older');
    expect(run()).toMatchObject({ kind: 'imported', from: olderDir });
    fs.rmSync(newDir, { recursive: true });
    write(legacyDir, 'instance-url.json', 'recent');
    expect(run()).toMatchObject({ kind: 'imported', from: legacyDir });
  });

  it('defers while the old app is running', () => {
    write(legacyDir, 'instance-url.json', '{}');
    fs.symlinkSync(`host-${process.pid}`, path.join(legacyDir, 'SingletonLock'));
    expect(run()).toEqual({ kind: 'deferred', from: legacyDir, reason: 'in-use' });
    expect(fs.existsSync(newDir)).toBe(false);
  });

  it('defers and cleans up when the copy fails', () => {
    write(legacyDir, 'instance-url.json', '{}');
    vi.spyOn(fs, 'renameSync').mockImplementation(() => { throw new Error('disk full'); });
    expect(run()).toMatchObject({ kind: 'deferred', from: legacyDir, reason: 'copy-failed' });
    expect(fs.readdirSync(root)).toEqual(['Backspace']);
  });
});

describe('isProfileInUse', () => {
  it('reads the Windows lock file', () => {
    write(legacyDir, 'lockfile', '');
    expect(isProfileInUse(legacyDir)).toBe(true);
  });

  it('ignores a lock that names no process', () => {
    fs.mkdirSync(legacyDir, { recursive: true });
    fs.symlinkSync('garbage', path.join(legacyDir, 'SingletonLock'));
    expect(isProfileInUse(legacyDir)).toBe(false);
  });
});
