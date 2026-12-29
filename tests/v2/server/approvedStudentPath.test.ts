/**
 * Mega missions 22 and 27: the student route with EVERY approval in place — SYNTHETIC, in this file only.
 *
 * Like reviewedReleaseE2E.test.ts, vi.mock replaces the decision, registry, ledger, governance-record and
 * consent modules for this file's module graph. Production modules stay empty (checked by other tests).
 * It shows that the web service is not simply stuck shut, that each layer alone closes it, that an approval
 * lapsing during a session stops that session, and (a pinned KNOWN GAP) what Policy B does not notice.
 */
import { describe, expect, it, vi } from 'vitest';

const T = vi.hoisted(() => ({
  bankHash: null as string | null,
  ledger: [] as { questionId: string; recordId: string; recordHash: string }[],
  governance: true,
  fault: false,
  validUntil: undefined as string | undefined,
  consent: { version: 'test-consent-1', statements: ['Synthetic statement for this test only.'] } as unknown,
  /** Replaces one release decision by a damaged value. */
  damage: {} as Record<string, unknown>,
}));
vi.mock('../../../src/v2/review/releaseDecisions.ts', () => ({
  get APPROVED_EXPERT_REVIEW_RULE() { return 'rule' in T.damage ? T.damage.rule : { requiredRoles: ['content', 'language_fairness'], minDistinctApprovers: 2 }; },
  get EXPERT_REVIEW_BANK_STATUS() { return 'status' in T.damage ? T.damage.status : 'active'; },
  get REGISTRY_AUTHORISERS() { return 'authorisers' in T.damage ? T.damage.authorisers : ['test-owner']; },
  get RELEASED_BANK_HASH() { return 'bankHash' in T.damage ? T.damage.bankHash : T.bankHash; },
}));
vi.mock('../../../src/v2/review/reviewerRegistry.ts', () => ({
  REVIEWER_REGISTRY: ['content', 'language_fairness'].map((role) => ({ reviewerId: `test-${role}`, roles: [role], expertise: 'Synthetic reviewer', registeredOn: '2026-01-01', registeredBy: 'test-owner' })),
}));
vi.mock('../../../src/v2/review/reviewLedger.ts', () => ({ get REVIEW_LEDGER() { return 'ledger' in T.damage ? T.damage.ledger : T.ledger; } }));
vi.mock('../../../src/v2/server/consent.ts', () => ({ get APPROVED_CONSENT() { return T.consent; } }));
vi.mock('../../../src/v2/review/releaseGovernanceRecords.ts', () => ({
  get RELEASE_GOVERNANCE() {
    if (T.fault) throw new Error('synthetic fault');
    if (!T.governance) return [];
    if ('governance' in T.damage) return T.damage.governance;
    const base = { approvedOn: '2026-03-01', bankHash: T.bankHash, conditions: [], ...(T.validUntil === undefined ? {} : { validUntil: T.validUntil }) };
    return [
      { ...base, kind: 'specialist_method_signoff', approvalId: 'TST-SPEC-1', approvedByRole: 'measurement_specialist', evidenceRef: 'TST-DR-1', methodologyRef: 'TST-METHOD-1', reviewScope: 'synthetic' },
      { ...base, kind: 'ethics_approval', approvalId: 'TST-ETH-1', approvedByRole: 'ethics_committee', evidenceRef: 'TST-DR-2', authority: 'synthetic', approvalScope: 'synthetic', studyVersion: 's1', participantArrangementsRef: 'TST-PART-1', dataArrangementsRef: 'TST-DATA-1', consentRequired: true, withdrawalRequired: true },
      { ...base, kind: 'pilot_evaluation', approvalId: 'TST-PILOT-1', approvedByRole: 'measurement_specialist', evidenceRef: 'TST-DR-3', protocolRef: 'TST-PROT-1', pilotScope: 'synthetic', pilotFrom: '2026-03-01', pilotTo: '2026-03-01', evaluationReportRef: 'TST-EVAL-1', specialistReviewRef: 'TST-SREV-1', outcome: 'supports_release', ethicsApprovalId: 'TST-ETH-1' },
      { ...base, kind: 'release_authorisation', approvalId: 'TST-REL-1', approvedByRole: 'owner', evidenceRef: 'TST-DR-4', releaseVersion: '0.0.1', prerequisiteApprovalIds: { specialist_method_signoff: 'TST-SPEC-1', ethics_approval: 'TST-ETH-1', pilot_evaluation: 'TST-PILOT-1' }, restrictions: [] },
    ];
  },
  get GOVERNANCE_REVOCATIONS() { return 'revocations' in T.damage ? T.damage.revocations : []; },
}));

import { buildItemModel } from '../../../src/v2/adaptive/items.ts';
import { studentPolicy } from '../../../src/v2/adaptive/policy.ts';
import { validateQuestionBank } from '../../../src/v2/config/questionBankValidator.ts';
import { createCareerConfig } from '../../../src/v2/content/careerConfig.ts';
import { createSampleQuestionBank } from '../../../src/v2/content/sampleQuestionBank.ts';
import { bankIdentity } from '../../../src/v2/review/releaseGate.ts';
import { questionContentHash, reviewRecordHash } from '../../../src/v2/review/reviewIntegrity.ts';
import { AssessmentService } from '../../../src/v2/server/assessmentService.ts';
import { MemorySessionStore } from '../../../src/v2/server/sessionStore.ts';
import { answerFor, codeOf, runToEnd, varied } from './helpers.ts';

/** The sample bank with two synthetic reviews per question, released and ledgered. */
function approvedBank(): any {
  const raw = createSampleQuestionBank() as any;
  for (const q of raw.questions) {
    q.metadata.status = 'active';
    q.metadata.reviews = ['content', 'language_fairness'].map((role, i) => ({
      questionId: q.id, questionVersion: q.metadata.version, decision: 'approved', revisionStatus: 'none_required', rationale: 'The statement names one concrete activity, matches the target area and reads clearly at the intended level.',
      recordId: `${q.id}-${i}`, reviewerId: `test-${role}`, role, expertise: 'Synthetic reviewer', date: '2026-02-01', contentHash: questionContentHash(q),
    }));
  }
  const v = validateQuestionBank(raw, createCareerConfig() as never);
  if (!v.ok) throw new Error(JSON.stringify(v.issues.slice(0, 2)));
  T.bankHash = bankIdentity(v.bank);
  T.ledger = v.bank.questions.flatMap((q) => (q.metadata.reviews ?? []).map((r) => ({ questionId: q.id, recordId: String(r.recordId), recordHash: reviewRecordHash(r) })));
  return raw;
}
const RAW = approvedBank();
function service(configuration: Record<string, unknown> = createCareerConfig()): AssessmentService {
  const built = buildItemModel(configuration, RAW);
  if (!built.ok) throw new Error(built.message);
  const bank = validateQuestionBank(RAW, built.model.config);
  if (!bank.ok) throw new Error('invalid');
  return new AssessmentService({ model: built.model, bank: bank.bank, policy: studentPolicy(), store: new MemorySessionStore() });
}
const agree = { acknowledged: true, consentVersion: 'test-consent-1' } as const;
const reset = (): unknown => Object.assign(T, { damage: {}, governance: true, fault: false, validUntil: undefined, consent: { version: 'test-consent-1', statements: ['Synthetic statement for this test only.'] } });

describe('synthetic: every approval in place', () => {
  it('a student session opens after consent to the current text, shows no draft and completes', () => {
    reset();
    const s = service();
    expect(s.releaseProblems()).toEqual([]);
    expect(s.availability()).toMatchObject({ available: true, mode: 'student', consent: T.consent });
    expect(codeOf(() => s.createSession({ acknowledged: true }))).toBe('INVALID_REQUEST');
    expect(codeOf(() => s.createSession({ acknowledged: true, consentVersion: 'older-text' }))).toBe('INVALID_REQUEST');
    const { token, session } = s.createSession(agree);
    expect(session.question!.draft).toBe(false);
    runToEnd(s, token, varied);
    expect(s.getResult(token)).toMatchObject({ mode: 'student', draftQuestionsShown: 0 });
  });

  it('each layer alone closes it', () => {
    for (const [change, reason] of [[{ consent: null }, /consent/], [{ governance: false }, /governance/], [{ validUntil: '2026-04-01' }, /expired/]] as const) {
      reset();
      Object.assign(T, change);
      const s = service();
      expect(s.releaseProblems().join(' ')).toMatch(reason);
      expect(codeOf(() => s.createSession(agree))).toBe('RELEASE_BLOCKED');
    }
    reset();
  });

  // M45: before, all of these passed the release check, and most of them started a student session.
  it.each([
    undefined, 0, 'consent-1', [], {}, { version: 'v' }, { version: 'v', statements: [] }, { version: 'v', statements: [''] }, { version: 'v', statements: ['Read this.', ' '] }, { version: 'v', statements: 'abc' },
    { version: 'v', statements: [5] }, { version: '', statements: ['Read this.'] }, { version: 'not valid!', statements: ['Read this.'] }, { version: 5, statements: ['Read this.'] }, { statements: ['Read this.'] },
  ])('a damaged consent text closes it: %j', (consent) => {
    reset();
    const s = service();
    const { token } = s.createSession(agree);
    T.consent = consent;
    expect(s.releaseProblems().join(' ')).toMatch(/consent text/);
    expect(s.availability()).toMatchObject({ available: false, consent: null });
    const version = (consent as { version?: string } | undefined)?.version;
    for (const consentVersion of [undefined, 'test-consent-1', version]) expect(codeOf(() => s.createSession({ acknowledged: true, ...(consentVersion === undefined ? {} : { consentVersion }) }))).toBe('RELEASE_BLOCKED');
    expect(codeOf(() => s.getSession(token))).toBe('RELEASE_BLOCKED');
    reset();
  });

  it.each([
    ['status', [undefined, null, '', 'draft', 'reviewed', 'retired', {}]],
    ['rule', [undefined, null, {}, 'x', { requiredRoles: [], minDistinctApprovers: 0 }, { requiredRoles: ['content'], minDistinctApprovers: 0 }, { requiredRoles: ['content'] }, { requiredRoles: ['content'], minDistinctApprovers: Number.NaN }]],
    ['bankHash', [undefined, null, '', 'x', {}]],
    ['governance', [undefined, null, {}, 'x', [null], [{}]]],
    ['revocations', [undefined, null, {}, [null]]],
    ['ledger', [undefined, null, {}, [], [null]]],
    ['authorisers', [undefined, null, {}, []]],
  ])('a damaged release decision never opens it: %s', (name, values) => {
    for (const value of values) {
      reset();
      T.damage = { [name]: value };
      let opened = false;
      try {
        const s = service();
        opened = s.releaseProblems().length === 0;
        s.createSession(agree);
        opened = true;
      } catch {
        // Refused, or the server cannot start at all: both are closed.
      }
      expect(opened, `${name} = ${JSON.stringify(value)}`).toBe(false);
    }
    reset();
    expect(service().releaseProblems()).toEqual([]);
  });

  it('an approval that lapses while the server runs stops sessions already open; they can still be deleted', () => {
    reset();
    const s = service();
    const { token, session } = s.createSession(agree);
    T.validUntil = '2026-04-01';
    expect(codeOf(() => s.getSession(token))).toBe('RELEASE_BLOCKED');
    expect(codeOf(() => s.submitAnswer(token, answerFor(session.question!)))).toBe('RELEASE_BLOCKED');
    s.deleteSession(token);
    reset();
  });

  it('an unexpected error while checking the release closes it, and is not passed on', () => {
    reset();
    const s = service();
    const { token } = s.createSession(agree);
    T.fault = true;
    expect(s.releaseProblems()).toEqual(['BLOCKED: release eligibility could not be evaluated']);
    expect(codeOf(() => s.createSession(agree))).toBe('RELEASE_BLOCKED');
    expect(codeOf(() => s.getSession(token))).toBe('RELEASE_BLOCKED');
    reset();
  });

  it('KNOWN GAP, pinned (D22-1): approvals for the bank stay valid when a career mapping changes; only the manifest shows it', () => {
    reset();
    const config = createCareerConfig() as any;
    // Two careers trade their deciding interest area. (Cruder changes break a structural profile rule and are refused.)
    const [qa, security] = ['qa-testing', 'cybersecurity'].map((id) => config.careers.find((c: any) => c.id === id));
    [qa.domainTiers, security.domainTiers] = [security.domainTiers, qa.domainTiers];
    const original = service();
    const remapped = service(config);
    expect(remapped.releaseProblems()).toEqual([]); // Policy B, as approved in D18-2, binds to the question bank only.
    expect(remapped.fingerprint).not.toBe(original.fingerprint);
  });
});
