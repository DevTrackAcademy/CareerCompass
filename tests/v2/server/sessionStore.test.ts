/** Mega mission 28: both session stores obey one contract; the SQLite schema refuses impossible records. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';
import { MemorySessionStore, type SessionRow, type SessionStore } from '../../../src/v2/server/sessionStore.ts';
import { SCHEMA_SQL, SqliteSessionStore } from '../../../src/v2/server/sqliteStore.ts';

const dir = mkdtempSync(join(tmpdir(), 'devtrack-store-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
const file = (): string => join(dir, `s${(n += 1)}.sqlite`);

const row = (id: string, over: Partial<SessionRow> = {}): SessionRow => ({
  sessionId: id, tokenHash: id.padEnd(64, '0'), mode: 'demonstration', state: 'in_progress', seed: 'seed', policyHash: 'p', releaseFingerprint: 'f'.repeat(64),
  consentVersion: null, createdAt: 1000, updatedAt: 1000, expiresAt: 5000, answers: [], ...over,
});

const STORES: readonly [string, () => SessionStore][] = [['memory', () => new MemorySessionStore()], ['sqlite', () => new SqliteSessionStore(':memory:')]];

describe.each(STORES)('session store contract: %s', (_name, make) => {
  it('returns a stored session by token hash only, with every field and every kind of answer', () => {
    const s = make();
    s.create(row('a'));
    expect(s.appendAnswer('a', 0, { itemId: 'q1', status: 'answered', category: 4 }, 'in_progress', 1100, 5100)).toBe(true);
    expect(s.appendAnswer('a', 1, { itemId: 'q2', status: 'skipped' }, 'in_progress', 1200, 5200)).toBe(true);
    expect(s.appendAnswer('a', 2, { itemId: 'q3', status: 'not_tried_yet' }, 'in_progress', 1300, 5300)).toBe(true);
    expect(s.appendAnswer('a', 3, { itemId: 'q4', status: 'answered', optionId: 'often' }, 'completed', 1400, 5400)).toBe(true);
    expect(s.findByTokenHash(row('a').tokenHash)).toEqual(row('a', {
      state: 'completed', updatedAt: 1400, expiresAt: 5400,
      answers: [{ itemId: 'q1', status: 'answered', category: 4 }, { itemId: 'q2', status: 'skipped' }, { itemId: 'q3', status: 'not_tried_yet' }, { itemId: 'q4', status: 'answered', optionId: 'often' }],
    }));
    expect(s.findByTokenHash('a')).toBeUndefined();
    s.close();
  });

  it('stores one answer per position: a second writer, a gap and a finished session are all refused', () => {
    const s = make();
    s.create(row('a'));
    expect(s.appendAnswer('a', 0, { itemId: 'q1', status: 'skipped' }, 'in_progress', 1100, 5100)).toBe(true);
    expect(s.appendAnswer('a', 0, { itemId: 'q9', status: 'skipped' }, 'in_progress', 1100, 5100)).toBe(false);
    expect(s.appendAnswer('a', 2, { itemId: 'q9', status: 'skipped' }, 'in_progress', 1100, 5100)).toBe(false);
    expect(s.finish('a', 'stopped_early', 1200, 5200)).toBe(true);
    expect(s.finish('a', 'completed', 1300, 5300)).toBe(false);
    expect(s.appendAnswer('a', 1, { itemId: 'q2', status: 'skipped' }, 'in_progress', 1300, 5300)).toBe(false);
    expect(s.findByTokenHash(row('a').tokenHash)).toMatchObject({ state: 'stopped_early', answers: [{ itemId: 'q1' }] });
    s.close();
  });

  it('deleting removes the session, its answers and its link to audit events; others are untouched', () => {
    const s = make();
    s.create(row('a'));
    s.create(row('b'));
    s.recordEvent({ at: 1, type: 'session_created', sessionId: 'a', count: 1 });
    s.recordEvent({ at: 2, type: 'session_created', sessionId: 'b', count: 1 });
    expect(s.delete('a')).toBe(true);
    expect(s.delete('a')).toBe(false);
    expect(s.findByTokenHash(row('a').tokenHash)).toBeUndefined();
    expect(s.events().map((e) => e.sessionId)).toEqual([null, 'b']);
    expect(s.count()).toBe(1);
    s.close();
  });

  it('purges exactly the sessions whose time has passed', () => {
    const s = make();
    s.create(row('a', { expiresAt: 2000 }));
    s.create(row('b', { expiresAt: 2001 }));
    expect(s.purgeExpired(2000)).toBe(1);
    expect(s.findByTokenHash(row('b').tokenHash)).toBeDefined();
    expect(s.purgeExpired(2000)).toBe(0);
    s.close();
  });

  it('refuses a repeated session ID or token hash', () => {
    const s = make();
    s.create(row('a'));
    expect(() => s.create(row('a'))).toThrow();
    expect(() => s.create(row('b', { tokenHash: row('a').tokenHash }))).toThrow();
    s.close();
  });
});

describe('SQLite store', () => {
  it('keeps sessions across a restart', () => {
    const path = file();
    const first = new SqliteSessionStore(path);
    first.create(row('a'));
    first.appendAnswer('a', 0, { itemId: 'q1', status: 'answered', category: 2 }, 'in_progress', 1100, 5100);
    first.close();
    const second = new SqliteSessionStore(path);
    expect(second.findByTokenHash(row('a').tokenHash)?.answers).toEqual([{ itemId: 'q1', status: 'answered', category: 2 }]);
    second.close();
  });

  it('refuses a database it did not create, and leaves it unchanged', () => {
    const path = file();
    const other = new DatabaseSync(path);
    other.exec('CREATE TABLE something (x INTEGER)');
    other.close();
    const before = readFileSync(path);
    expect(() => new SqliteSessionStore(path)).toThrow(/not a DevTrack V2 session database/);
    expect(readFileSync(path).equals(before)).toBe(true);
    const text = file();
    writeFileSync(text, 'this is not a database, only a text file with some words in it');
    expect(() => new SqliteSessionStore(text)).toThrow();
    expect(readFileSync(text, 'utf8')).toMatch(/^this is not a database/);
  });

  it('the schema itself refuses impossible records', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`PRAGMA foreign_keys = ON; ${SCHEMA_SQL}`);
    const session = (over: Record<string, string | number | null> = {}): void => {
      const v = { id: 's', hash: 'h'.repeat(64), mode: 'demonstration', state: 'in_progress', consent: null, created: 1, expires: 9, ...over };
      db.prepare('INSERT INTO assessment_session VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(v.id, v.hash, v.mode, v.state, 'x', 'p', 'f'.repeat(64), v.consent, v.created, v.created, v.expires);
    };
    expect(() => session({ mode: 'student' })).toThrow(/CHECK/); // a student session without consent
    expect(() => session({ mode: 'admin' })).toThrow(/CHECK/);
    expect(() => session({ state: 'open' })).toThrow(/CHECK/);
    expect(() => session({ expires: 0 })).toThrow(/CHECK/);
    expect(() => session({ hash: 'short' })).toThrow(/CHECK/);
    session();
    const answer = db.prepare('INSERT INTO answer VALUES (?, ?, ?, ?, ?, ?)');
    expect(() => answer.run('nobody', 0, 'q', 'skipped', null, null)).toThrow(/FOREIGN KEY/);
    expect(() => answer.run('s', 50, 'q', 'skipped', null, null)).toThrow(/CHECK/);
    expect(() => answer.run('s', 0, 'q', 'skipped', 3, null)).toThrow(/CHECK/);
    expect(() => answer.run('s', 0, 'q', 'answered', null, null)).toThrow(/CHECK/);
    expect(() => answer.run('s', 0, 'q', 'answered', 3, 'x')).toThrow(/CHECK/);
    answer.run('s', 0, 'q', 'answered', 3, null);
    expect(() => answer.run('s', 0, 'r', 'skipped', null, null)).toThrow(/UNIQUE|PRIMARY/);
    expect(() => answer.run('s', 1, 'q', 'skipped', null, null)).toThrow(/UNIQUE/);
    db.close();
  });

  it('treats hostile text as data', () => {
    const s = new SqliteSessionStore(':memory:');
    s.create(row('a'));
    const hostile = "'; DROP TABLE answer; --";
    expect(s.findByTokenHash(hostile)).toBeUndefined();
    expect(s.appendAnswer('a', 0, { itemId: hostile, status: 'answered', optionId: hostile }, 'in_progress', 1100, 5100)).toBe(true);
    expect(s.findByTokenHash(row('a').tokenHash)?.answers).toEqual([{ itemId: hostile, status: 'answered', optionId: hostile }]);
    s.close();
  });
});
