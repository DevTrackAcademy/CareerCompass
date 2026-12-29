/**
 * Storage failures (M41). A full disk, a locked file or a refused write must be reported as what it is, must not
 * leave half an answer behind and must not end the server. Synthetic sessions, temporary files, loopback only.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOST, start } from '../../../src/v2/cli/server.ts';
import { hashToken } from '../../../src/v2/server/assessmentService.ts';
import { SqliteSessionStore } from '../../../src/v2/server/sqliteStore.ts';
import { answerFor, demoService, serve } from './helpers.ts';

let folder = '';
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'devtrack-storage-'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  rmSync(folder, { recursive: true, force: true });
});

async function freePort(): Promise<number> {
  const probe = createServer();
  await new Promise<void>((resolve) => probe.listen(0, HOST, () => resolve()));
  const { port } = probe.address() as AddressInfo;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

describe('a write that SQLite itself undoes', () => {
  it('reports the real cause, stores nothing of the answer, and the same answer works afterwards', async () => {
    const file = join(folder, 's.db');
    const store = new SqliteSessionStore(file);
    const { service, clock } = demoService({ store });
    const { token, session } = service.createSession({ acknowledged: true });
    const answer = answerFor(session.question!);
    clock.t += 1000; // so that a half-undone write would show in the time of the last change
    const other = new DatabaseSync(file);
    // SQLite ends the transaction itself here, as it does for a full disk.
    other.exec("CREATE TRIGGER refuse BEFORE INSERT ON answer BEGIN SELECT RAISE(ROLLBACK, 'simulated full disk'); END;");

    expect(() => service.submitAnswer(token, answer)).toThrow('simulated full disk');
    const s = await serve(service);
    const reply = await s.call('POST', '/api/v2/session/answers', { token, body: answer });
    await s.close();
    expect([reply.status, reply.body.error.code]).toEqual([500, 'INTERNAL']);
    expect(reply.text).not.toContain('simulated');
    const row = store.findByTokenHash(hashToken(token))!;
    expect([row.answers.length, row.updatedAt === row.createdAt]).toEqual([0, true]);

    other.exec('DROP TRIGGER refuse');
    other.close();
    expect(service.submitAnswer(token, answer).session.answered).toBe(1);
    store.close();
  });
});

describe('the regular removal of expired sessions', () => {
  it('a locked file does not end the server; it is reported without details and tried again', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const written: string[] = [];
    vi.spyOn(process.stderr, 'write').mockImplementation((text) => {
      written.push(String(text));
      return true;
    });
    const file = join(folder, 'private-name.db');
    const running = await start({ devDemo: true, port: await freePort(), db: file });
    const other = new DatabaseSync(file);
    try {
      other.exec("INSERT INTO assessment_session VALUES ('old', '" + 'a'.repeat(64) + "', 'demonstration', 'in_progress', 's', 'p', '" + 'b'.repeat(64) + "', NULL, 1, 1, 2)");
      const left = (): unknown => (other.prepare('SELECT count(*) AS n FROM assessment_session').get() as { n: number }).n;
      other.exec('BEGIN IMMEDIATE');
      expect(() => vi.advanceTimersByTime(60_000)).not.toThrow();
      other.exec('ROLLBACK');
      expect(left()).toBe(1);
      expect(written.join('')).toMatch(/^Expired sessions could not be removed; this is tried again every minute \(Error at sqliteStore\.ts:\d+ \(SQLite 5\)\)\.\n$/);
      expect(written.join('')).not.toMatch(/locked|private-name/);

      vi.advanceTimersByTime(60_000);
      expect(left()).toBe(0);
      expect(written).toHaveLength(1);
    } finally {
      other.close();
      await running.close();
    }
  }, 15_000);
});
