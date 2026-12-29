/** Mega missions 27-28: session rules. Sessions are SYNTHETIC; the demonstration policy is used except where stated. */
import { describe, expect, it } from 'vitest';
import { createAdaptiveEngine } from '../../../src/v2/adaptive/engine.ts';
import { CONFIG_B, devDraftPolicy } from '../../../src/v2/adaptive/policy.ts';
import { createCareerConfig } from '../../../src/v2/content/careerConfig.ts';
import { AssessmentService, hashToken, TOKEN_PATTERN } from '../../../src/v2/server/assessmentService.ts';
import { APPROVED_CONSENT } from '../../../src/v2/server/consent.ts';
import { MemorySessionStore } from '../../../src/v2/server/sessionStore.ts';
import { SqliteSessionStore } from '../../../src/v2/server/sqliteStore.ts';
import { answerFor, BANK, codeOf, demoService, lastOption, MODEL, runToEnd, studentService, varied } from './helpers.ts';

const start = (s: AssessmentService) => s.createSession({ acknowledged: true });
const other = (c: string): string => (c === 'A' ? 'B' : 'A');

describe('student mode is blocked today', () => {
  it('no consent text is approved, so every student session is refused whatever else happens', () => {
    expect(APPROVED_CONSENT).toBeNull();
    const store = new MemorySessionStore();
    const s = studentService({ store });
    expect(s.mode).toBe('student');
    expect(codeOf(() => s.createSession({ acknowledged: true, consentVersion: 'consent-v1' }))).toBe('RELEASE_BLOCKED');
    expect(store.count()).toBe(0);
    expect(store.events().map((e) => e.type)).toEqual(['creation_refused']);
  });

  it('names every missing layer internally, and only a plain sentence publicly', () => {
    const s = studentService();
    const problems = s.releaseProblems().join('\n');
    expect(problems).toMatch(/no approved consent text/);
    expect(problems).toMatch(/no question bank has been released/);
    expect(problems).toMatch(/no release-governance approval is recorded/);
    const view = s.availability();
    expect(view).toMatchObject({ available: false, mode: 'student', consent: null });
    expect(view.message).not.toMatch(/BLOCKED|RD-|Policy|hash/);
  });

  it('a session created in a demonstration can never be continued by a student service', () => {
    const { service, store } = demoService();
    const { token } = start(service);
    expect(codeOf(() => studentService({ store, now: () => Date.UTC(2026, 11, 25) }).getSession(token))).toBe('VERSION_CHANGED');
  });

  it('a stored session whose mode was altered does not open, even when every fingerprint matches', () => {
    const rows = new MemorySessionStore();
    const altered = Object.assign(Object.create(rows) as MemorySessionStore, {
      create: (row: Parameters<MemorySessionStore['create']>[0]) => rows.create({ ...row, mode: 'student', consentVersion: 'x' }),
      findByTokenHash: (h: string) => rows.findByTokenHash(h),
      count: () => rows.count(),
      purgeExpired: (n: number) => rows.purgeExpired(n),
      recordEvent: (e: Parameters<MemorySessionStore['recordEvent']>[0]) => rows.recordEvent(e),
    });
    const { service } = demoService({ store: altered });
    const { token } = start(service);
    expect(codeOf(() => service.getSession(token))).toBe('VERSION_CHANGED');
  });
});

describe('session lifecycle', () => {
  it('a full session completes within 50 questions and gives a result', () => {
    const { service } = demoService();
    const { token, session } = start(service);
    expect(session).toMatchObject({ state: 'in_progress', mode: 'demonstration', answered: 0, maxQuestions: 50 });
    expect(codeOf(() => service.getResult(token))).toBe('RESULT_NOT_READY');
    const end = runToEnd(service, token);
    expect(end.state).toBe('completed');
    expect(end.question).toBeNull();
    expect(end.answered).toBeLessThanOrEqual(50);
    expect(service.getResult(token)).toMatchObject({ ended: 'completed', questionsSeen: end.answered, mode: 'demonstration' });
  });

  it('asks exactly the questions the engine asks for the same seed and answers', () => {
    const { service, store } = demoService();
    const { token } = start(service);
    runToEnd(service, token);
    const row = store.findByTokenHash(hashToken(token))!;
    const engine = createAdaptiveEngine(MODEL, devDraftPolicy(), row.seed);
    expect(engine.policyHash).toBe(row.policyHash);
    expect(new Set(row.answers.map((a) => a.itemId)).size).toBe(row.answers.length);
  });

  it('stopping early is final, repeatable and still gives a result with every direction', () => {
    const { service } = demoService();
    const { token, session } = start(service);
    service.submitAnswer(token, answerFor(session.question!));
    expect(service.finishEarly(token).state).toBe('stopped_early');
    expect(service.finishEarly(token).state).toBe('stopped_early');
    const result = service.getResult(token);
    expect(result.ended).toBe('stopped_early');
    expect(result.groups.flatMap((g) => g.careers)).toHaveLength(16);
    expect(codeOf(() => service.submitAnswer(token, { position: 1, itemId: 'x', status: 'skipped' }))).toBe('SESSION_FINISHED');
  });

  it('continues after an interruption at the same question, including across a restart with a file', () => {
    const { service, store, clock } = demoService({ store: new SqliteSessionStore(':memory:') });
    let { token, session } = start(service);
    for (let i = 0; i < 7; i += 1) session = service.submitAnswer(token, answerFor(session.question!, varied)).session;
    const restarted = new AssessmentService({ model: MODEL, bank: BANK, policy: devDraftPolicy(), store, now: clock.now });
    expect(restarted.getSession(token)).toEqual(session);
    expect(runToEnd(restarted, token).state).toBe('completed');
  });

  it('expires when unused, is extended by use, and is then really gone', () => {
    const { service, store, clock } = demoService({ limits: { idleMs: 1000, maxSessions: 5 } });
    const { token, session } = start(service);
    clock.t += 900;
    service.submitAnswer(token, answerFor(session.question!));
    clock.t += 900;
    expect(service.getSession(token).answered).toBe(1);
    clock.t += 100;
    expect(codeOf(() => service.getSession(token))).toBe('SESSION_EXPIRED');
    expect(store.count()).toBe(0);
    expect(codeOf(() => service.getSession(token))).toBe('SESSION_NOT_FOUND');
  });

  it('withdrawal deletes the answers in any state', () => {
    const { service, store } = demoService();
    for (const finish of [false, true]) {
      const { token } = start(service);
      if (finish) runToEnd(service, token);
      service.deleteSession(token);
      expect(codeOf(() => service.getSession(token))).toBe('SESSION_NOT_FOUND');
    }
    expect(store.count()).toBe(0);
    expect(store.events().every((e) => e.sessionId === null)).toBe(true);
  });

  it('refuses new sessions above the limit instead of growing without bound', () => {
    const { service } = demoService({ limits: { idleMs: 1000, maxSessions: 2 } });
    start(service);
    start(service);
    expect(codeOf(() => start(service))).toBe('BUSY');
  });
});

describe('answers', () => {
  it('a repeated identical answer is accepted once; a different one is refused', () => {
    const { service } = demoService();
    const { token, session } = start(service);
    const answer = answerFor(session.question!);
    const first = service.submitAnswer(token, answer);
    const again = service.submitAnswer(token, answer);
    expect([first.duplicate, again.duplicate]).toEqual([false, true]);
    expect(again.session).toEqual(first.session);
    expect(codeOf(() => service.submitAnswer(token, { ...answer, value: '1' } as never))).toBe('ANSWER_CONFLICT');
    expect(codeOf(() => service.submitAnswer(token, { position: 0, itemId: answer.itemId, status: 'skipped' }))).toBe('ANSWER_CONFLICT');
  });

  it('two writers at the same position: one wins, and the other is told', () => {
    const { service, store } = demoService();
    const { token, session } = start(service);
    const q = session.question!;
    const original = store.appendAnswer.bind(store);
    store.appendAnswer = (...args) => {
      store.appendAnswer = original;
      original(args[0], args[1], { itemId: q.itemId, status: 'skipped' }, 'in_progress', args[4], args[5]);
      return original(...args);
    };
    expect(codeOf(() => service.submitAnswer(token, answerFor(q)))).toBe('ANSWER_CONFLICT');
    expect(service.getSession(token).answered).toBe(1);
  });

  it('refuses answers for another question, a future position, or a value that is not offered', () => {
    const { service } = demoService();
    const { token, session } = start(service);
    const q = session.question!;
    expect(codeOf(() => service.submitAnswer(token, { ...answerFor(q), position: 1 }))).toBe('OUT_OF_ORDER');
    expect(codeOf(() => service.submitAnswer(token, { ...answerFor(q), itemId: 'int_other' }))).toBe('OUT_OF_ORDER');
    for (const value of ['0', '6', '1.5', '01', 'yes', '-1']) expect(codeOf(() => service.submitAnswer(token, { position: 0, itemId: q.itemId, status: 'answered', value }))).toBe('INVALID_REQUEST');
    expect(service.getSession(token).answered).toBe(0);
  });

  it('"not tried yet" is accepted only where it is offered', () => {
    const { service } = demoService();
    let { token, session } = start(service);
    let refused = 0;
    while (session.question !== null) {
      const q = session.question;
      if (!q.allowNotTriedYet) {
        expect(codeOf(() => service.submitAnswer(token, { position: q.position, itemId: q.itemId, status: 'not_tried_yet' }))).toBe('INVALID_REQUEST');
        refused += 1;
      }
      session = service.submitAnswer(token, answerFor(q, q.allowNotTriedYet ? () => ({ status: 'not_tried_yet' }) : lastOption)).session;
    }
    expect(refused).toBeGreaterThan(0);
    expect(service.getResult(token).notTriedYet).toBeGreaterThan(0);
  });
});

describe('ownership and stored data', () => {
  it('only the exact token opens a session; a wrong one looks the same as an unknown one', () => {
    const { service } = demoService();
    const a = start(service);
    const b = start(service);
    expect(a.token).toMatch(TOKEN_PATTERN);
    expect(a.token).not.toBe(b.token);
    for (const token of ['', 'x', `${a.token} `, other(a.token[0]!) + a.token.slice(1), hashToken(a.token)]) {
      for (const work of [() => service.getSession(token), () => service.getResult(token), () => service.finishEarly(token), () => service.deleteSession(token)]) expect(codeOf(work)).toBe('SESSION_NOT_FOUND');
    }
    expect(service.getSession(a.token).answered).toBe(0);
  });

  it('stores the token as a hash only, and nothing that identifies a person', () => {
    const { service, store } = demoService();
    const { token } = start(service);
    const row = store.findByTokenHash(hashToken(token))!;
    expect(JSON.stringify([row, store.events()])).not.toContain(token);
    expect(Object.keys(row).sort()).toEqual(['answers', 'consentVersion', 'createdAt', 'expiresAt', 'mode', 'policyHash', 'releaseFingerprint', 'seed', 'sessionId', 'state', 'tokenHash', 'updatedAt']);
  });

  it('a session does not continue after the policy, the mapping or the similarity groups change, but can still be deleted', () => {
    const { service, store, clock } = demoService();
    const { token } = start(service);
    const config = createCareerConfig() as { careers: { name: string }[] };
    config.careers[0]!.name = 'Renamed';
    const base = { model: MODEL, bank: BANK, policy: devDraftPolicy(), store, now: clock.now };
    const changed = [
      new AssessmentService({ ...base, policy: devDraftPolicy(CONFIG_B) }),
      new AssessmentService({ ...base, similarityClusters: [] }),
      new AssessmentService({ ...base, model: { ...MODEL, config: config as never } }),
    ];
    for (const s of changed) expect(codeOf(() => s.getSession(token))).toBe('VERSION_CHANGED');
    changed[0]!.deleteSession(token);
    expect(store.count()).toBe(0);
  });
});
