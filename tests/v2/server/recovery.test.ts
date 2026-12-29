/**
 * Failure and recovery (M40): interrupted writes, restarts, unusable files, lost logs and restored copies.
 * Synthetic sessions, temporary folders, this computer only. The server is started and killed as a real program.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, openSync, closeSync, readFileSync, rmSync, writeFileSync, writeSync, chmodSync } from 'node:fs';
import { request } from 'node:http';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST, start } from '../../../src/v2/cli/server.ts';
import { DEFAULT_LIMITS, hashToken } from '../../../src/v2/server/assessmentService.ts';
import { API_PREFIX as P, type QuestionView } from '../../../src/v2/server/contracts.ts';
import { SqliteSessionStore } from '../../../src/v2/server/sqliteStore.ts';
import { answerFor, codeOf, demoService, runToEnd, serve, varied } from './helpers.ts';

let folder = '';
let children: ChildProcess[] = [];
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'devtrack-recovery-'));
});
afterEach(async () => {
  await Promise.all(children.map(end));
  children = [];
  vi.restoreAllMocks();
  rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

const START = { acknowledged: true } as const;
async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, HOST, () => resolve()));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}
const end = (c: ChildProcess): Promise<void> => new Promise((resolve) => {
  if (c.exitCode !== null || c.signalCode !== null) return resolve();
  c.once('exit', () => resolve());
  c.kill('SIGKILL');
});
async function program(port: number, db: string): Promise<ChildProcess> {
  const c = spawn(process.execPath, ['src/v2/cli/server.ts', '--dev-demo', '--port', String(port), '--db', db], { stdio: ['ignore', 'pipe', 'pipe'] });
  children.push(c);
  c.stderr!.resume();
  await new Promise<void>((resolve, reject) => {
    c.stdout!.on('data', (d: Buffer) => { if (String(d).includes('Ctrl+C')) resolve(); });
    c.once('exit', (code) => reject(new Error(`the server ended with ${code}`)));
  });
  return c;
}
const send = async (port: number, method: string, path: string, token = '', body?: unknown): Promise<{ status: number; body: any }> => {
  const r = await fetch(`http://${HOST}:${port}${P}${path}`, { method, headers: { authorization: `Bearer ${token}`, ...(method === 'POST' ? { 'content-type': 'application/json' } : {}) }, ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}) });
  return { status: r.status, body: r.status === 204 ? null : await r.json() };
};

describe('the program is killed while people answer', () => {
  it('every confirmed answer is still there after a restart, and the session can be finished', async () => {
    const db = join(folder, 's.db');
    let port = await freePort();
    let server = await program(port, db);
    const people = await Promise.all([1, 2, 3].map(async () => {
      const r = await send(port, 'POST', '/sessions', '', START);
      return { token: r.body.token as string, next: r.body.session.question as QuestionView, confirmed: [] as string[] };
    }));
    const answerAll = (rounds: number, stopped: () => boolean): Promise<unknown> => Promise.all(people.map(async (p) => {
      for (let i = 0; i < rounds && !stopped() && p.next !== null; i += 1) {
        const body = answerFor(p.next, varied);
        try {
          const r = await send(port, 'POST', '/session/answers', p.token, body);
          p.confirmed.push(body.itemId);
          p.next = r.body.session.question;
        } catch {
          return; // The connection broke: this answer was not confirmed.
        }
      }
    }));
    for (const wait of [60, 140]) {
      let killed = false;
      const answering = answerAll(1000, () => killed);
      await new Promise((r) => setTimeout(r, wait));
      killed = true;
      await end(server);
      await answering;
      port = await freePort();
      server = await program(port, db);
      const file = new DatabaseSync(db);
      expect(file.prepare('PRAGMA integrity_check').all()).toEqual([{ integrity_check: 'ok' }]);
      expect(file.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
      for (const p of people) {
        const stored = (file.prepare('SELECT item_id FROM answer JOIN assessment_session USING (session_id) WHERE token_hash = ? ORDER BY position').all(hashToken(p.token)) as { item_id: string }[]).map((x) => x.item_id);
        // At most the one unconfirmed answer may be there as well.
        expect(stored.slice(0, p.confirmed.length)).toEqual(p.confirmed);
        expect(stored.length - p.confirmed.length).toBeLessThanOrEqual(1);
        const now = await send(port, 'GET', '/session', p.token);
        expect([now.status, now.body.answered]).toEqual([200, stored.length]);
        p.confirmed = stored;
        p.next = now.body.question;
      }
      file.close();
    }
    expect(people.some((p) => p.confirmed.length > 0)).toBe(true);
    await answerAll(60, () => false);
    for (const p of people) expect((await send(port, 'GET', '/session/result', p.token)).body.ended).toBe('completed');
  }, 40_000);

  it('a write cut off half-way through the file is undone when the file is opened again', () => {
    const file = join(folder, 's.db');
    const store = new SqliteSessionStore(file);
    const { service, clock } = demoService({ store });
    const kept = service.createSession(START).token;
    runToEnd(service, kept);
    const before = store.findByTokenHash(hashToken(kept));
    const whole = readFileSync(file);
    const writer = new DatabaseSync(file);
    // A tiny cache makes SQLite write changed pages into the file before the transaction ends.
    writer.exec('PRAGMA cache_size = 1; PRAGMA cache_spill = 1; BEGIN IMMEDIATE; UPDATE assessment_session SET seed = hex(randomblob(9000)); DELETE FROM answer;');
    for (let i = 0; i < 200; i += 1) writer.exec("INSERT INTO audit_event (at, type, session_id, count) VALUES (1, hex(randomblob(500)), NULL, 1)");
    const cut = join(folder, 'cut.db');
    copyFileSync(file, cut);
    copyFileSync(`${file}-journal`, `${cut}-journal`);
    writer.exec('ROLLBACK');
    writer.close();
    store.close();
    expect(readFileSync(cut).equals(whole)).toBe(false);

    const again = new SqliteSessionStore(cut);
    expect(again.findByTokenHash(hashToken(kept))).toEqual(before);
    expect(demoService({ store: again, now: clock.now }).service.getResult(kept).ended).toBe('completed');
    again.close();
    expect(existsSync(`${cut}-journal`)).toBe(false);
  });

  it('the store keeps the settings that make this possible', () => {
    const exec = vi.spyOn(DatabaseSync.prototype, 'exec');
    const store = new SqliteSessionStore(join(folder, 's.db'));
    const own = exec.mock.contexts[0] as DatabaseSync;
    const value = (name: string): unknown => Object.values(own.prepare(`PRAGMA ${name}`).get() as object)[0];
    // A journal on the disk, waiting for the disk at every write, real deletion, and answers that go with their session.
    expect(['journal_mode', 'synchronous', 'secure_delete', 'foreign_keys'].map(value)).toEqual(['delete', 2, 1, 1]);
    store.close();
  });

  it('a request that breaks off in the middle records nothing and harms nobody', async () => {
    const { service } = demoService();
    const s = await serve(service);
    const { token } = service.createSession(START);
    await new Promise<void>((resolve) => {
      const r = request({ host: HOST, port: s.port, path: `${P}/session/answers`, method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json', 'content-length': 100 } });
      r.on('error', () => resolve());
      r.write('{"position":0,');
      setTimeout(() => r.destroy(), 50);
    });
    expect((await s.call('GET', `${P}/session`, { token })).body.answered).toBe(0);
    expect(s.logs.filter((l) => l.fault !== undefined)).toEqual([]);
    await s.close();
  });
});

describe('the event list cannot be written', () => {
  it('what the person asked for is still done and reported truthfully; the operator is told', async () => {
    const file = join(folder, 's.db');
    const store = new SqliteSessionStore(file);
    const faults: unknown[] = [];
    const { service } = demoService({ store, onFault: (e) => faults.push(e) });
    const other = new DatabaseSync(file);
    other.exec("CREATE TRIGGER refuse BEFORE INSERT ON audit_event BEGIN SELECT RAISE(ABORT, 'simulated failure'); END;");
    const s = await serve(service);
    const made = await s.call('POST', `${P}/sessions`, { body: START });
    expect(made.status).toBe(201);
    const { token } = made.body;
    expect((await s.call('POST', `${P}/session/finish`, { token, body: {} })).body.state).toBe('stopped_early');
    // Before the repair this said "Your earlier answers are kept", although they had just been deleted.
    expect((await s.call('DELETE', `${P}/session`, { token })).status).toBe(204);
    expect(store.count()).toBe(0);
    expect(faults).toHaveLength(3);
    await s.close();
    other.close();
    store.close();
  });

  it('an expired session is reported as expired even when its removal has to wait', () => {
    const file = join(folder, 's.db');
    const store = new SqliteSessionStore(file);
    const faults: unknown[] = [];
    const { service, clock } = demoService({ store, onFault: (e) => faults.push(e) });
    const { token } = service.createSession(START);
    clock.t += DEFAULT_LIMITS.idleMs;
    const other = new DatabaseSync(file);
    other.exec('BEGIN IMMEDIATE');
    expect(codeOf(() => service.getSession(token))).toBe('SESSION_EXPIRED');
    expect(faults).toHaveLength(1);
    other.exec('ROLLBACK');
    other.close();
    expect(service.purgeExpired()).toBe(1);
    store.close();
  });
});

describe('files that cannot be used', () => {
  it('a file damaged while the server runs: plain message, a useful log line, and the server stays up', async () => {
    const file = join(folder, 'private-name.db');
    const store = new SqliteSessionStore(file);
    const { service } = demoService({ store });
    const { token } = service.createSession(START);
    runToEnd(service, token);
    const s = await serve(service);
    const size = readFileSync(file).length;
    const handle = openSync(file, 'r+');
    writeSync(handle, Buffer.alloc(size - 4096, 0x5a), 0, size - 4096, 4096);
    // The change counter in the header, so that SQLite reads the file again instead of answering from memory.
    writeSync(handle, Buffer.from([0x7f, 0, 0, 0]), 0, 4, 24);
    closeSync(handle);
    for (const [method, path] of [['GET', '/session/result'], ['DELETE', '/session']] as const) {
      const r = await s.call(method, `${P}${path}`, { token });
      expect([r.status, r.body.error.code], path).toEqual([500, 'INTERNAL']);
      expect(r.text).not.toMatch(/private-name|malformed|SQL/i);
    }
    expect((await s.call('GET', `${P}/health`)).status).toBe(200);
    const faults = s.logs.filter((l) => l.fault !== undefined).map((l) => l.fault);
    expect(faults).toHaveLength(2);
    for (const f of faults) expect(f).toMatch(/^Error at sqliteStore\.ts:\d+ \(SQLite \d+\)$/);
    await s.close();
    store.close();
  });

  it('a start that fails leaves nothing open and changes no file', async () => {
    const db = join(folder, 's.db');
    new SqliteSessionStore(db).close();
    const original = readFileSync(db);
    const blocker = createServer();
    await new Promise<void>((resolve) => blocker.listen(0, HOST, () => resolve()));
    const { port } = blocker.address() as AddressInfo;
    await expect(start({ devDemo: true, port, db })).rejects.toThrow(/EADDRINUSE/);
    await new Promise<void>((resolve) => blocker.close(() => resolve()));
    // Windows refuses to delete a file that is still open.
    rmSync(db);
    expect(existsSync(db)).toBe(false);

    await expect(start({ devDemo: true, port, db: folder })).rejects.toThrow(/unable to open/);
    await expect(start({ devDemo: true, port, db: join(folder, 'missing', 's.db') })).rejects.toThrow(/unable to open/);
    writeFileSync(db, original);
    chmodSync(db, 0o444);
    await expect(start({ devDemo: true, port, db })).rejects.toThrow(/readonly/);
    chmodSync(db, 0o666);
    expect(readFileSync(db).equals(original)).toBe(true);
  });
});

describe('the log cannot be written', () => {
  it('the server goes on answering when the window or program that reads its log is gone', async () => {
    const port = await freePort();
    const c = await program(port, join(folder, 's.db'));
    c.stdout!.destroy();
    for (let i = 0; i < 5; i += 1) {
      expect((await send(port, 'GET', '/health')).status).toBe(200);
      await new Promise((r) => setTimeout(r, 60));
    }
    expect(c.exitCode).toBeNull();
  }, 15_000);
});

describe('an older copy is put back', () => {
  it('sessions past their lifetime are removed at the start; younger ones that were deleted come back', async () => {
    const db = join(folder, 's.db');
    const copy = join(folder, 'copy.db');
    const store = new SqliteSessionStore(db);
    const now = Date.now();
    const past = demoService({ store, now: () => now - DEFAULT_LIMITS.idleMs - 1000 }).service.createSession(START).token;
    const recent = demoService({ store, now: () => now - 60_000 }).service.createSession(START).token;
    copyFileSync(db, copy);
    const { service } = demoService({ store, now: () => now });
    service.deleteSession(recent);
    // The event list says that something was deleted, but by design not what: it cannot repeat the deletion.
    expect(store.events().filter((e) => e.type === 'session_deleted')).toEqual([{ at: now, type: 'session_deleted', sessionId: null, count: 1 }]);
    store.close();
    copyFileSync(copy, db);
    const port = await freePort();
    const running = await start({ devDemo: true, port, db });
    expect((await send(port, 'GET', '/session', past)).status).toBe(401);
    expect((await send(port, 'GET', '/session', recent)).status).toBe(200);
    await running.close();
  });
});
