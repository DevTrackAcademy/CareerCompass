/**
 * DevTrack V2 — session storage contract and the in-memory store (mega mission 28).
 *
 * What a session record holds is deliberately small: no name, e-mail, student number, IP address or
 * device detail. The access token itself is never stored, only its SHA-256. Results are not stored either:
 * they are rebuilt from the answers (the engine is deterministic), so there is no second copy to protect.
 */
import type { AdaptiveResponse } from '../adaptive/engine.ts';
import type { ServiceMode, SessionState } from './contracts.ts';

export interface SessionRow {
  readonly sessionId: string;
  readonly tokenHash: string;
  readonly mode: ServiceMode;
  readonly state: SessionState;
  readonly seed: string;
  readonly policyHash: string;
  /** dataManifest fingerprint: a session never continues under a different bank, mapping or policy. */
  readonly releaseFingerprint: string;
  /** Version of the approved consent text agreed to; null in a demonstration (there is no approved text). */
  readonly consentVersion: string | null;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly expiresAt: number;
  readonly answers: readonly AdaptiveResponse[];
}

/** Audit events say what happened, never what was answered. */
export const AUDIT_EVENTS = Object.freeze(['session_created', 'session_completed', 'session_stopped', 'session_deleted', 'sessions_expired', 'creation_refused', 'version_refused'] as const);
export type AuditEventType = (typeof AUDIT_EVENTS)[number];

export interface AuditEvent {
  readonly at: number;
  readonly type: AuditEventType;
  /** Removed (null) when the session is deleted, so a withdrawal leaves no trace of that session. */
  readonly sessionId: string | null;
  readonly count: number;
}

export interface SessionStore {
  create(row: SessionRow): void;
  findByTokenHash(tokenHash: string): SessionRow | undefined;
  /** Adds the answer only if exactly `position` answers are stored and the session is in progress. False = someone else was first. */
  appendAnswer(sessionId: string, position: number, answer: AdaptiveResponse, state: SessionState, at: number, expiresAt: number): boolean;
  /** Ends an in-progress session. False when it is not in progress. */
  finish(sessionId: string, state: Exclude<SessionState, 'in_progress'>, at: number, expiresAt: number): boolean;
  delete(sessionId: string): boolean;
  /** Deletes every session whose expiry time has passed; returns how many. */
  purgeExpired(now: number): number;
  count(): number;
  recordEvent(event: AuditEvent): void;
  events(): readonly AuditEvent[];
  close(): void;
}

/** Newest events kept by the in-memory store. */
export const MEMORY_EVENT_LIMIT = 1000;

export class MemorySessionStore implements SessionStore {
  readonly #rows = new Map<string, SessionRow>();
  readonly #byToken = new Map<string, string>();
  #events: AuditEvent[] = [];

  create(row: SessionRow): void {
    if (this.#rows.has(row.sessionId) || this.#byToken.has(row.tokenHash)) throw new Error('A session with this ID or token already exists.');
    this.#rows.set(row.sessionId, Object.freeze({ ...row, answers: Object.freeze([...row.answers]) }));
    this.#byToken.set(row.tokenHash, row.sessionId);
  }

  findByTokenHash(tokenHash: string): SessionRow | undefined {
    const id = this.#byToken.get(tokenHash);
    return id === undefined ? undefined : this.#rows.get(id);
  }

  appendAnswer(sessionId: string, position: number, answer: AdaptiveResponse, state: SessionState, at: number, expiresAt: number): boolean {
    const row = this.#rows.get(sessionId);
    if (row === undefined || row.state !== 'in_progress' || row.answers.length !== position) return false;
    this.#rows.set(sessionId, Object.freeze({ ...row, state, updatedAt: at, expiresAt, answers: Object.freeze([...row.answers, Object.freeze({ ...answer })]) }));
    return true;
  }

  finish(sessionId: string, state: Exclude<SessionState, 'in_progress'>, at: number, expiresAt: number): boolean {
    const row = this.#rows.get(sessionId);
    if (row === undefined || row.state !== 'in_progress') return false;
    this.#rows.set(sessionId, Object.freeze({ ...row, state, updatedAt: at, expiresAt }));
    return true;
  }

  delete(sessionId: string): boolean {
    const row = this.#rows.get(sessionId);
    if (row === undefined) return false;
    this.#rows.delete(sessionId);
    this.#byToken.delete(row.tokenHash);
    this.#events = this.#events.map((e) => (e.sessionId === sessionId ? Object.freeze({ ...e, sessionId: null }) : e));
    return true;
  }

  purgeExpired(now: number): number {
    const expired = [...this.#rows.values()].filter((r) => r.expiresAt <= now);
    for (const r of expired) this.delete(r.sessionId);
    return expired.length;
  }

  count(): number {
    return this.#rows.size;
  }

  recordEvent(event: AuditEvent): void {
    this.#events.push(Object.freeze({ ...event }));
    if (this.#events.length > MEMORY_EVENT_LIMIT) this.#events = this.#events.slice(-MEMORY_EVENT_LIMIT);
  }

  events(): readonly AuditEvent[] {
    return Object.freeze([...this.#events]);
  }

  close(): void {
    this.#rows.clear();
    this.#byToken.clear();
    this.#events = [];
  }
}
