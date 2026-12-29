/**
 * Mega mission 11, phase 10: release-gate NEGATIVE scenarios against the REAL production modules
 * (no vi.mock). Every record here is SYNTHETIC. The positive control, with test-only decisions,
 * is tests/v2/reviewedReleaseE2E.test.ts. Nothing here weakens or bypasses the gate.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateQuestionBank } from '../../src/v2/config/questionBankValidator.ts';
import { createCareerConfig } from '../../src/v2/content/careerConfig.ts';
import { createSampleQuestionBank } from '../../src/v2/content/sampleQuestionBank.ts';
import { APPROVED_EXPERT_REVIEW_RULE, EXPERT_REVIEW_BANK_STATUS, REGISTRY_AUTHORISERS, RELEASED_BANK_HASH } from '../../src/v2/review/releaseDecisions.ts';
import { bankIdentity, studentReleaseProblems } from '../../src/v2/review/releaseGate.ts';
import { REVIEWER_REGISTRY } from '../../src/v2/review/reviewerRegistry.ts';
import { REVIEW_LEDGER } from '../../src/v2/review/reviewLedger.ts';
import { questionContentHash } from '../../src/v2/review/reviewIntegrity.ts';

type Mutable = Record<string, any>;
const RATIONALE = 'The statement names one concrete activity, matches the target area and reads clearly at the intended level.';
const approvals = (q: Mutable, reviewers: readonly [string, string][]) =>
  reviewers.map(([reviewerId, role], i) => ({ recordId: `${q.id}-syn-${i}`, questionId: q.id, questionVersion: q.metadata.version, reviewerId, role, expertise: 'Synthetic', date: '2026-02-01', decision: 'approved', revisionStatus: 'none_required', rationale: RATIONALE, contentHash: questionContentHash(q as never) }));

function gate(edit: (q: Mutable) => void): string[] {
  const bank = createSampleQuestionBank() as Mutable;
  const q = bank.questions[0];
  edit(q);
  const v = validateQuestionBank(bank, createCareerConfig() as never);
  if (!v.ok) throw new Error(`scenario must reach the gate, not stop at the validator: ${v.issues.map((i) => i.code).join(', ')}`);
  return studentReleaseProblems(v.bank.questions[0]!, bankIdentity(v.bank));
}

describe('release gate: production decisions are still unset', () => {
  it('no rule, no expert-review status, no registrar, no reviewer, no ledger entry, no released bank', () => {
    expect(APPROVED_EXPERT_REVIEW_RULE).toBeNull();
    expect(EXPERT_REVIEW_BANK_STATUS).toBeNull();
    expect(RELEASED_BANK_HASH).toBeNull();
    expect(REGISTRY_AUTHORISERS).toHaveLength(0);
    expect(REVIEWER_REGISTRY).toHaveLength(0);
    expect(REVIEW_LEDGER).toHaveLength(0);
  });
});

describe('release gate: negative scenarios (real gate)', () => {
  it('1 no reviews: blocked', () => {
    expect(gate(() => {}).length).toBeGreaterThan(0);
  });
  it('2 partial review (one approval only): blocked', () => {
    expect(gate((q) => { q.metadata.status = 'active'; q.metadata.reviews = approvals(q, [['syn-content', 'content']]); }).length).toBeGreaterThan(0);
  });
  it('3-6 a complete-looking synthetic review set is still blocked, because no owner, specialist, ethics or pilot decision is recorded', () => {
    const p = gate((q) => { q.metadata.status = 'active'; q.metadata.reviews = approvals(q, [['syn-content', 'content'], ['syn-language', 'language_fairness']]); });
    expect(p.length).toBeGreaterThan(0);
    expect(p.join(' ')).toMatch(/RD-15|released/);
  });
  it('7 conflicting opinions (one approval, one change request) on a draft question: blocked', () => {
    const p = gate((q) => {
      const r = approvals(q, [['syn-content', 'content'], ['syn-language', 'language_fairness']]);
      r[1] = { ...r[1]!, decision: 'changes_requested', revisionStatus: 'required' };
      q.metadata.reviews = r;
    });
    expect(p.length).toBeGreaterThan(0);
  });
  it('8 invalid identity (reviewer not in the registry): blocked', () => {
    expect(gate((q) => { q.metadata.status = 'active'; q.metadata.reviews = approvals(q, [['not-registered', 'content'], ['also-not', 'language_fairness']]); }).length).toBeGreaterThan(0);
  });
  it('10 tampered evidence (wording changed after approval): blocked', () => {
    const p = gate((q) => {
      q.metadata.status = 'active';
      q.metadata.reviews = approvals(q, [['syn-content', 'content'], ['syn-language', 'language_fairness']]);
      q.text = `${q.text} (edited)`;
    });
    expect(p.length).toBeGreaterThan(0);
  });
  it('unidentified bank (no hash): blocked', () => {
    const bank = createSampleQuestionBank() as Mutable;
    const v = validateQuestionBank(bank, createCareerConfig() as never);
    if (!v.ok) throw new Error('sample bank should validate');
    expect(studentReleaseProblems(v.bank.questions[0]!, undefined).length).toBeGreaterThan(0);
  });
});

describe('release gate: scope (known limits, recorded so they are not mistaken for checks)', () => {
  const src = readFileSync('src/v2/review/releaseGate.ts', 'utf8') + readFileSync('src/v2/review/releaseDecisions.ts', 'utf8');
  it('9/11/12 the gate does not read decision history (A-10) or two-stage locks (A-7); both stay isolated', () => {
    expect(src).not.toMatch(/decisionHistory|twoStageReview/);
  });
  it('4-6 the gate has no separate input for specialist evaluation, ethics approval or a pilot; these are held only by the unset owner decisions above', () => {
    expect(src).not.toMatch(/ethics|pilot/i);
  });
});
