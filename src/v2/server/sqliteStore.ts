/**
 * DevTrack V2 — SQLite session store using Node's built-in node:sqlite (mega mission 28).
 *
 * FOUNDATION ONLY. It is off unless a file is named explicitly (src/v2/cli/server.ts --db, demonstration
 * mode only). Choosing a production database, its location, retention period and access list are owner,
 * institution and ethics decisions (docs/v2/M28/); nothing here makes them. SQLite does not encrypt the file.
 *
 * Every value is bound as a parameter; no SQL is built from input. CHECK and FOREIGN KEY constraints
 * repeat the service's rules, so a bug in the service cannot store an impossible session.
 */
import { closeSync, openSync, readSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { AdaptiveResponse } from '../adaptive/engine.ts';
import type { ServiceMode, SessionState } from './contracts.ts';
import type { AuditEvent, AuditEventType, SessionRow, SessionStore } from './sessionStore.ts';

export const SCHEMA_VERSION = 1;

export const SCHEMA_SQL = `
CREATE TABLE assessment_session (
  session_id          TEXT PRIMARY KEY,
  token_hash          TEXT NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  mode                TEXT NOT NULL CHECK (mode IN ('student', 'demonstration')),
  state               TEXT NOT NULL CHECK (state IN ('in_progress', 'completed', 'stopped_early')),
  seed                TEXT NOT NULL,
  policy_hash         TEXT NOT NULL,
  release_fingerprint TEXT NOT NULL CHECK (length(release_fingerprint) = 64),
  consent_version     TEXT,
  created_at          INTEGER NOT NULL,
  updated_at          INTEGER NOT NULL CHECK (updated_at >= created_at),
  expires_at          INTEGER NOT NULL CHECK (expires_at > created_at),
  CHECK (mode = 'demonstration' OR consent_version IS NOT NULL)
) STRICT;
CREATE INDEX assessment_session_expiry ON assessment_session (expires_at);
CREATE TABLE answer (
  session_id  TEXT NOT NULL REFERENCES assessment_session (session_id) ON DELETE CASCADE,
  position    INTEGER NOT NULL CHECK (position BETWEEN 0 AND 49),
  item_id     TEXT NOT NULL,
  status      TEXT NOT NULL CHECK (status IN ('answered', 'skipped', 'not_tried_yet')),
  category    INTEGER,
  option_id   TEXT,
  PRIMARY KEY (session_id, position),
  UNIQUE (session_id, item_id),
  CHECK ((status = 'answered') = ((category IS NULL) <> (option_id IS NULL))),
  CHECK (status = 'answered' OR (category IS NULL AND option_id IS NULL))
) STRICT, WITHOUT ROWID;
CREATE TABLE audit_event (
  event_id   INTEGER PRIMARY KEY,
  at         INTEGER NOT NULL,
  type       TEXT NOT NULL,
  session_id TEXT REFERENCES assessment_session (session_id) ON DELETE SET NULL,
  count      INTEGER NOT NULL CHECK (count >= 0)
) STRICT;
CREATE INDEX audit_event_session ON audit_event (session_id);
`;

type Row = Record<string, string | number | bigint | null | Uint8Array>;

function answerOf(r: Row): AdaptiveResponse {
  const itemId = String(r.item_id);
  if (r.status === 'answered') return r.category === null ? { itemId, status: 'answered', optionId: String(r.option_id) } : { itemId, status: 'answered', category: Number(r.category) };
  return { itemId, status: r.status as 'skipped' | 'not_tried_yet' };
}

const NOT_OURS = `This file is not a DevTrack V2 session database of schema version ${SCHEMA_VERSION}. It was not changed.`;
const TABLES = ['answer', 'assessment_session', 'audit_event'];

/**
 * True when the first bytes show a database of another program: another version number, or write-ahead mode, which
 * DevTrack never uses. It is read as a plain file, because merely opening such a database with SQLite can change it.
 */
function clearlyForeign(path: string): boolean {
  let file: number;
  try {
    file = openSync(path, 'r');
  } catch {
    return false; // Not there yet, or not readable: SQLite reports that itself, as it does for a folder.
  }
  try {
    const head = Buffer.alloc(100);
    if (readSync(file, head, 0, 100, 0) < 100 || head.toString('latin1', 0, 16) !== 'SQLite format 3\0') return false;
    return head[18] === 2 || ![0, SCHEMA_VERSION].includes(head.readUInt32BE(60));
  } catch {
    return false;
  } finally {
    closeSync(file);
  }
}

export class SqliteSessionStore implements SessionStore {
  readonly #db: DatabaseSync;

  /** Opens (or creates) the database. A file written by a different schema version is refused, never altered. */
  constructor(path: string) {
    if (clearlyForeign(path)) throw new Error(NOT_OURS);
    this.#db = new DatabaseSync(path);
    try {
      // Look first: nothing is set or written before the file is known to be new or DevTrack's own.
      this.#db.exec('PRAGMA busy_timeout = 2000;');
      const version = Number((this.#db.prepare('PRAGMA user_version').get() as Row).user_version);
      const tables = (this.#db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as Row[]).map((r) => String(r.name));
      const fresh = version === 0 && tables.length === 0;
      if (!fresh && !(version === SCHEMA_VERSION && TABLES.every((t) => tables.includes(t)))) throw new Error(NOT_OURS);
      // secure_delete overwrites deleted rows; DELETE journalling leaves no write-ahead file behind.
      this.#db.exec('PRAGMA foreign_keys = ON; PRAGMA secure_delete = ON; PRAGMA journal_mode = DELETE;');
      if (fresh) this.#transaction(() => this.#db.exec(`${SCHEMA_SQL} PRAGMA user_version = ${SCHEMA_VERSION};`));
    } catch (error) {
      this.#db.close();
      throw error;
    }
  }

  #transaction<T>(work: () => T): T {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const out = work();
      this.#db.exec('COMMIT');
      return out;
    } catch (error) {
      try {
        this.#db.exec('ROLLBACK');
      } catch {
        // SQLite has already undone the transaction (a full disk, for example). The first error is the one to report.
      }
      throw error;
    }
  }

  create(row: SessionRow): void {
    if (row.answers.length > 0) throw new Error('A new session has no answers.');
    this.#db
      .prepare('INSERT INTO assessment_session (session_id, token_hash, mode, state, seed, policy_hash, release_fingerprint, consent_version, created_at, updated_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(row.sessionId, row.tokenHash, row.mode, row.state, row.seed, row.policyHash, row.releaseFingerprint, row.consentVersion, row.createdAt, row.updatedAt, row.expiresAt);
  }

  findByTokenHash(tokenHash: string): SessionRow | undefined {
    const r = this.#db.prepare('SELECT * FROM assessment_session WHERE token_hash = ?').get(tokenHash) as Row | undefined;
    if (r === undefined) return undefined;
    const answers = (this.#db.prepare('SELECT * FROM answer WHERE session_id = ? ORDER BY position').all(String(r.session_id)) as Row[]).map(answerOf);
    return {
      sessionId: String(r.session_id),
      tokenHash: String(r.token_hash),
      mode: r.mode as ServiceMode,
      state: r.state as SessionState,
      seed: String(r.seed),
      policyHash: String(r.policy_hash),
      releaseFingerprint: String(r.release_fingerprint),
      consentVersion: r.consent_version === null ? null : String(r.consent_version),
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
      expiresAt: Number(r.expires_at),
      answers,
    };
  }

  appendAnswer(sessionId: string, position: number, answer: AdaptiveResponse, state: SessionState, at: number, expiresAt: number): boolean {
    return this.#transaction(() => {
      // Compare-and-set: the update applies only while the session is in progress with exactly `position` answers.
      const updated = this.#db
        .prepare("UPDATE assessment_session SET state = ?, updated_at = ?, expires_at = ? WHERE session_id = ? AND state = 'in_progress' AND (SELECT count(*) FROM answer WHERE answer.session_id = assessment_session.session_id) = ?")
        .run(state, at, expiresAt, sessionId, position);
      if (Number(updated.changes) !== 1) return false;
      this.#db
        .prepare('INSERT INTO answer (session_id, position, item_id, status, category, option_id) VALUES (?, ?, ?, ?, ?, ?)')
        .run(sessionId, position, answer.itemId, answer.status, 'category' in answer ? answer.category : null, 'optionId' in answer ? answer.optionId : null);
      return true;
    });
  }

  finish(sessionId: string, state: Exclude<SessionState, 'in_progress'>, at: number, expiresAt: number): boolean {
    return Number(this.#db.prepare("UPDATE assessment_session SET state = ?, updated_at = ?, expires_at = ? WHERE session_id = ? AND state = 'in_progress'").run(state, at, expiresAt, sessionId).changes) === 1;
  }

  delete(sessionId: string): boolean {
    return Number(this.#db.prepare('DELETE FROM assessment_session WHERE session_id = ?').run(sessionId).changes) === 1;
  }

  purgeExpired(now: number): number {
    return Number(this.#db.prepare('DELETE FROM assessment_session WHERE expires_at <= ?').run(now).changes);
  }

  count(): number {
    return Number((this.#db.prepare('SELECT count(*) AS n FROM assessment_session').get() as Row).n);
  }

  recordEvent(event: AuditEvent): void {
    this.#db.prepare('INSERT INTO audit_event (at, type, session_id, count) VALUES (?, ?, ?, ?)').run(event.at, event.type, event.sessionId, event.count);
  }

  events(): readonly AuditEvent[] {
    return (this.#db.prepare('SELECT at, type, session_id, count FROM audit_event ORDER BY event_id').all() as Row[]).map((r) => ({
      at: Number(r.at),
      type: r.type as AuditEventType,
      sessionId: r.session_id === null ? null : String(r.session_id),
      count: Number(r.count),
    }));
  }

  close(): void {
    this.#db.close();
  }
}
