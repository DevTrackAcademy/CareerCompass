/**
 * DevTrack V2 — assessment session service: every server-side rule, with no HTTP in it (mega mission 27/28).
 *
 * Lifecycle:  (nothing) -> in_progress -> completed | stopped_early -> deleted
 *             any state -> removed when it expires
 *
 * - The engine decides which question is next and whether an answer is valid; this service never does.
 * - The mode is read from the policy (allowsDraftQuestions), so no caller can label a draft session "student".
 * - Student sessions need, on EVERY request that shows a question, an approved consent text, every Policy B
 *   approval still valid today, and a released bank. The engine's own gate then still applies per question.
 *   (The engine evaluates approvals once, when its model is built; a long-running server must ask again.)
 * - Ownership is a random 256-bit token; only its SHA-256 is stored, and "unknown" and "not yours" look the same.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createAdaptiveEngine, LogMismatchError, replaySession, responseProblem, submitResponse, type AdaptiveEngine, type AdaptiveResponse, type SessionSnapshot } from '../adaptive/engine.ts';
import type { ItemModel } from '../adaptive/items.ts';
import { allowsDraftQuestions, type SelectionPolicy } from '../adaptive/policy.ts';
import { buildAdaptiveReport } from '../adaptive/report.ts';
import { releasedBankProblem } from '../review/releaseGate.ts';
import { governanceEligibility } from '../review/releaseGovernance.ts';
import { buildDataManifest } from '../release/dataManifest.ts';
import { APPROVED_CONSENT } from './consent.ts';
import type { AnswerAccepted, AnswerRequest, ApiErrorCode, AvailabilityView, CreatedSession, ResultView, ServiceMode, SessionView } from './contracts.ts';
import { questionView, ratingValue } from './questionView.ts';
import { buildResultView } from './resultView.ts';
import type { AuditEvent, SessionRow, SessionStore } from './sessionStore.ts';

export class ServiceError extends Error {
  readonly code: ApiErrorCode;
  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** PROVISIONAL demonstration values, not retention decisions (docs/v2/M28/M28_RETENTION_AND_DELETION.md). */
export const DEFAULT_LIMITS = Object.freeze({ idleMs: 2 * 60 * 60 * 1000, maxSessions: 500 });

export interface ServiceOptions {
  readonly model: ItemModel;
  /** The validated bank the model was built from: identifies it to the gate and in the fingerprint. */
  readonly bank: unknown;
  readonly policy: SelectionPolicy;
  readonly store: SessionStore;
  readonly similarityClusters?: readonly (readonly string[])[];
  readonly limits?: Readonly<{ idleMs: number; maxSessions: number }>;
  readonly now?: () => number;
  /** Told about a storage fault that did not stop the request (an event that could not be written, a removal that has to wait). */
  readonly onFault?: (error: unknown) => void;
}

export const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
export const hashToken = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');

const NOT_FOUND = 'We could not find this session. It may have finished, expired or been removed.';
const BLOCKED_MESSAGE = 'DevTrack is not open to students yet. The questions still need to be reviewed and approved before anyone can use them.';

/** Form of a consent version, in the approved record and in a request. */
export const CONSENT_VERSION = /^[A-Za-z0-9._-]{1,40}$/;

/** Why the consent record cannot be used (undefined when it can). A record without readable statements asks nobody for consent. */
function consentProblem(consent: unknown): string | undefined {
  if (consent === null || consent === undefined) return 'BLOCKED: no approved consent text exists';
  const { version, statements } = consent as { version?: unknown; statements?: unknown };
  const usable = typeof version === 'string' && CONSENT_VERSION.test(version) && Array.isArray(statements) && statements.length > 0 && Array.from(statements).every((s) => typeof s === 'string' && s.trim() !== '');
  return usable ? undefined : 'BLOCKED: the approved consent text is malformed (it needs a version and at least one statement, none of them empty)';
}

export class AssessmentService {
  readonly mode: ServiceMode;
  readonly fingerprint: string;
  readonly #model: ItemModel;
  readonly #policy: SelectionPolicy;
  readonly #store: SessionStore;
  readonly #limits: Readonly<{ idleMs: number; maxSessions: number }>;
  readonly #now: () => number;
  readonly #onFault: (error: unknown) => void;
  readonly #bankHash: string;
  readonly #policyHash: string;

  constructor(options: ServiceOptions) {
    this.#model = options.model;
    this.#store = options.store;
    this.#limits = options.limits ?? DEFAULT_LIMITS;
    this.#now = options.now ?? Date.now;
    this.#onFault = options.onFault ?? (() => undefined);
    const probe = createAdaptiveEngine(options.model, options.policy, 'service-start');
    // The engine's frozen snapshot, never the caller's object.
    this.#policy = probe.policy;
    this.#policyHash = probe.policyHash;
    this.mode = allowsDraftQuestions(this.#policy) ? 'demonstration' : 'student';
    const manifest = buildDataManifest({ bank: options.bank, configuration: options.model.config, policy: this.#policy, ...(options.similarityClusters !== undefined ? { similarityClusters: options.similarityClusters } : {}) });
    this.fingerprint = manifest.fingerprint;
    this.#bankHash = manifest.components.questionBank;
  }

  /** Why students may not be shown questions right now (empty when they may). For operators and tests; never sent to a browser. */
  releaseProblems(): readonly string[] {
    if (this.mode === 'demonstration') return [];
    const problems: string[] = [];
    try {
      const consent = consentProblem(APPROVED_CONSENT);
      if (consent !== undefined) problems.push(consent);
      const bank = releasedBankProblem(this.#bankHash);
      if (bank !== undefined) problems.push(bank);
      const governance = governanceEligibility(this.#bankHash);
      if (!governance.eligible) problems.push(...governance.problems, ...(governance.problems.length === 0 ? ['BLOCKED: governance is not eligible'] : []));
      if (problems.length === 0 && replaySession(this.#engine('service-probe'), []).next.kind !== 'present') problems.push('BLOCKED: no question is admissible for students');
    } catch {
      problems.push('BLOCKED: release eligibility could not be evaluated');
    }
    return problems;
  }

  availability(): AvailabilityView {
    const available = this.releaseProblems().length === 0;
    return Object.freeze({
      available,
      mode: this.mode,
      message: !available ? BLOCKED_MESSAGE : this.mode === 'demonstration' ? 'Development demonstration with draft questions. Not for use with real students.' : 'DevTrack is open.',
      maxQuestions: this.#policy.maxQuestions,
      consent: this.mode === 'student' && available ? APPROVED_CONSENT : null,
    });
  }

  createSession(input: { readonly acknowledged: true; readonly consentVersion?: string }): CreatedSession {
    this.purgeExpired();
    const at = this.#now();
    if (this.releaseProblems().length > 0) {
      this.#record({ at, type: 'creation_refused', sessionId: null, count: 1 });
      throw new ServiceError('RELEASE_BLOCKED', BLOCKED_MESSAGE);
    }
    let consentVersion: string | null = null;
    if (this.mode === 'student') {
      const required = (APPROVED_CONSENT as { version: string } | null)?.version;
      if (required === undefined || input.consentVersion !== required) throw new ServiceError('INVALID_REQUEST', 'Please read and agree to the current consent text first.');
      consentVersion = required;
    }
    if (this.#store.count() >= this.#limits.maxSessions) throw new ServiceError('BUSY', 'Too many sessions are open right now. Please try again later.');
    const token = randomBytes(32).toString('base64url');
    const row: SessionRow = {
      sessionId: randomUUID(),
      tokenHash: hashToken(token),
      mode: this.mode,
      state: 'in_progress',
      seed: randomUUID(),
      policyHash: this.#policyHash,
      releaseFingerprint: this.fingerprint,
      consentVersion,
      createdAt: at,
      updatedAt: at,
      expiresAt: at + this.#limits.idleMs,
      answers: [],
    };
    this.#store.create(row);
    this.#record({ at, type: 'session_created', sessionId: row.sessionId, count: 1 });
    return { token, session: this.#view(row) };
  }

  getSession(token: string): SessionView {
    const row = this.#current(token);
    if (row.state === 'in_progress') this.#assertOpen();
    return this.#view(row);
  }

  submitAnswer(token: string, request: AnswerRequest): AnswerAccepted {
    const row = this.#current(token);
    const repeated = row.answers[request.position];
    if (repeated !== undefined) {
      if (sameAnswer(repeated, request)) return { duplicate: true, session: this.getSession(token) };
      throw new ServiceError('ANSWER_CONFLICT', 'This question already has a different answer. Reload to continue from where you were.');
    }
    if (row.state !== 'in_progress') throw new ServiceError('SESSION_FINISHED', 'This session is finished. Your summary is ready.');
    this.#assertOpen();
    if (request.position !== row.answers.length) throw new ServiceError('OUT_OF_ORDER', 'That is not the current question. Reload to continue from where you were.');
    const { engine, snapshot } = this.#replay(row);
    const next = snapshot.next;
    if (next.kind !== 'present' || next.item.id !== request.itemId) throw new ServiceError('OUT_OF_ORDER', 'That is not the current question. Reload to continue from where you were.');
    const response = toResponse(request, next.item.kind === 'experience' ? 'experience' : 'rating', next.item.labels.length);
    if (response === undefined || responseProblem(next.item, response, next.allowNotTriedYet) !== undefined) throw new ServiceError('INVALID_REQUEST', 'Please choose one of the answers shown.');
    const result = submitResponse(engine, snapshot, response);
    if (!result.ok) throw new ServiceError('INVALID_REQUEST', 'Please choose one of the answers shown.');
    const state = result.snapshot.next.kind === 'complete' ? 'completed' : 'in_progress';
    const at = this.#now();
    if (!this.#store.appendAnswer(row.sessionId, request.position, response, state, at, at + this.#limits.idleMs)) {
      // Another request stored an answer first (double click, second tab): report what is stored now.
      const now = this.#current(token).answers[request.position];
      if (now !== undefined && sameAnswer(now, request)) return { duplicate: true, session: this.getSession(token) };
      throw new ServiceError('ANSWER_CONFLICT', 'This question already has a different answer. Reload to continue from where you were.');
    }
    if (state === 'completed') this.#record({ at, type: 'session_completed', sessionId: row.sessionId, count: 1 });
    return { duplicate: false, session: this.#view(this.#current(token)) };
  }

  /** Ends the session early. Repeating it, or finishing a completed session, changes nothing. */
  finishEarly(token: string): SessionView {
    const row = this.#current(token);
    if (row.state === 'in_progress') {
      const at = this.#now();
      if (this.#store.finish(row.sessionId, 'stopped_early', at, at + this.#limits.idleMs)) this.#record({ at, type: 'session_stopped', sessionId: row.sessionId, count: 1 });
    }
    return this.#view(this.#current(token));
  }

  getResult(token: string): ResultView {
    const row = this.#current(token);
    if (row.state === 'in_progress') throw new ServiceError('RESULT_NOT_READY', 'Finish or stop the questions first to see your summary.');
    const { engine, snapshot } = this.#replay(row);
    return buildResultView(buildAdaptiveReport(engine, snapshot, row.state), row.mode);
  }

  /** Withdrawal: removes the session and its answers. Works in every state, even when release is blocked or the version changed. */
  deleteSession(token: string): void {
    const row = this.#owned(token);
    this.#store.delete(row.sessionId);
    this.#record({ at: this.#now(), type: 'session_deleted', sessionId: null, count: 1 });
  }

  purgeExpired(): number {
    const at = this.#now();
    const n = this.#store.purgeExpired(at);
    if (n > 0) this.#record({ at, type: 'sessions_expired', sessionId: null, count: n });
    return n;
  }

  /**
   * Notes an event. It never decides the outcome: by the time an event is written the answer is stored or the session
   * is deleted, and telling the person otherwise would be false. The fault goes to the operator instead.
   */
  #record(event: AuditEvent): void {
    try {
      this.#store.recordEvent(event);
    } catch (error) {
      this.#onFault(error);
    }
  }

  #engine(seed: string): AdaptiveEngine {
    return createAdaptiveEngine(this.#model, this.#policy, seed);
  }

  #assertOpen(): void {
    if (this.releaseProblems().length > 0) throw new ServiceError('RELEASE_BLOCKED', BLOCKED_MESSAGE);
  }

  /** The session this token owns, still within its lifetime. */
  #owned(token: string): SessionRow {
    const row = TOKEN_PATTERN.test(token) ? this.#store.findByTokenHash(hashToken(token)) : undefined;
    if (row === undefined) throw new ServiceError('SESSION_NOT_FOUND', NOT_FOUND);
    if (row.expiresAt <= this.#now()) {
      try {
        this.purgeExpired();
      } catch (error) {
        // Locked or full for a moment: the session stays closed, and the regular removal tries again.
        this.#onFault(error);
      }
      throw new ServiceError('SESSION_EXPIRED', 'This session was not used for a while, so it has been removed. You can start again.');
    }
    return row;
  }

  /** As #owned, and made under exactly the current questions, mappings, policy and mode. */
  #current(token: string): SessionRow {
    const row = this.#owned(token);
    if (row.releaseFingerprint !== this.fingerprint || row.policyHash !== this.#policyHash || row.mode !== this.mode) {
      this.#record({ at: this.#now(), type: 'version_refused', sessionId: row.sessionId, count: 1 });
      throw new ServiceError('VERSION_CHANGED', 'The questions have changed since this session started, so it cannot continue. Please start again.');
    }
    return row;
  }

  #replay(row: SessionRow): { engine: AdaptiveEngine; snapshot: SessionSnapshot } {
    const engine = this.#engine(row.seed);
    try {
      return { engine, snapshot: replaySession(engine, row.answers) };
    } catch (error) {
      if (error instanceof LogMismatchError) throw new ServiceError('VERSION_CHANGED', 'This session can no longer be continued. Please start again.');
      throw error;
    }
  }

  #view(row: SessionRow): SessionView {
    let question = null;
    if (row.state === 'in_progress') {
      const { engine, snapshot } = this.#replay(row);
      question = questionView(engine, snapshot);
    }
    return Object.freeze({ state: row.state, mode: row.mode, answered: row.answers.length, maxQuestions: this.#policy.maxQuestions, question, expiresAt: new Date(row.expiresAt).toISOString() });
  }
}

function toResponse(request: AnswerRequest, kind: 'rating' | 'experience', points: number): AdaptiveResponse | undefined {
  if (request.status !== 'answered') return { itemId: request.itemId, status: request.status };
  if (kind === 'experience') return { itemId: request.itemId, status: 'answered', optionId: request.value };
  const category = ratingValue(request.value, points);
  return category === undefined ? undefined : { itemId: request.itemId, status: 'answered', category };
}

function sameAnswer(stored: AdaptiveResponse, request: AnswerRequest): boolean {
  if (stored.itemId !== request.itemId || stored.status !== request.status) return false;
  if (stored.status !== 'answered' || request.status !== 'answered') return true;
  return ('category' in stored ? String(stored.category) : stored.optionId) === request.value;
}
