/**
 * DevTrack V2 — Policy B release governance. Designed in mega mission 18; approved by the project owner
 * (D18-1, D18-2, 2026-12-24) and implemented in mega mission 21. Implementing it records NO approval:
 * the records module starts empty, so every student release stays blocked.
 *
 * Before any question can reach a student, four approvals must exist for the EXACT question
 * bank being administered (identified by questionBankHash):
 *   1. specialist_method_signoff — measurement specialist
 *   2. ethics_approval           — ethics committee or institution
 *   3. pilot_evaluation          — measurement specialist, after a pilot under that ethics approval
 *   4. release_authorisation     — project owner (Model C), citing the three approvals above
 *
 * Fail closed throughout: anything missing, malformed, future-dated, expired, revoked,
 * duplicated, for another bank, or inconsistent blocks; an unexpected error blocks.
 * The code checks the FORM of each record, never the truth of the document it cites.
 */
import { isRecord, isValidCalendarDate } from '../config/validationPrimitives.ts';
import { GOVERNANCE_REVOCATIONS, RELEASE_GOVERNANCE } from './releaseGovernanceRecords.ts';

export const GOVERNANCE_KINDS = Object.freeze(['specialist_method_signoff', 'ethics_approval', 'pilot_evaluation', 'release_authorisation'] as const);
export type GovernanceKind = (typeof GOVERNANCE_KINDS)[number];

/**
 * The role vocabulary of the decision-history prototype (its OWNER_ROLES), repeated here so the gate does not import
 * that unconnected prototype; a test keeps the two lists identical.
 */
export const GOVERNANCE_ROLES = Object.freeze(['owner', 'measurement_specialist', 'institution', 'ethics_committee', 'coordinator'] as const);
export type GovernanceRole = (typeof GOVERNANCE_ROLES)[number];

/** The roles that may give each kind (Model C). The coordinator (review coordination) gives none. */
export const REQUIRED_APPROVER: Readonly<Record<GovernanceKind, readonly GovernanceRole[]>> = Object.freeze({
  specialist_method_signoff: Object.freeze(['measurement_specialist'] as const),
  ethics_approval: Object.freeze(['ethics_committee', 'institution'] as const),
  pilot_evaluation: Object.freeze(['measurement_specialist'] as const),
  release_authorisation: Object.freeze(['owner'] as const),
});

const LABEL: Readonly<Record<GovernanceKind, string>> = Object.freeze({
  specialist_method_signoff: 'measurement specialist method sign-off',
  ethics_approval: 'institutional/ethics approval',
  pilot_evaluation: 'pilot evaluation approval',
  release_authorisation: 'final release authorisation',
});

interface ApprovalBase {
  /** Unique ID of this approval, e.g. GOV-SPEC-001. */
  readonly approvalId: string;
  readonly approvedByRole: GovernanceRole;
  /** YYYY-MM-DD; not in the future. */
  readonly approvedOn: string;
  /** Decision-record ID of the document kept outside the repository. Unique across approvals. */
  readonly evidenceRef: string;
  /** questionBankHash of the exact bank approved (64 lower-case hex). */
  readonly bankHash: string;
  /** Optional YYYY-MM-DD after which the approval lapses. */
  readonly validUntil?: string;
  /** Conditions or limitations stated by the approver (may be empty). */
  readonly conditions: readonly string[];
}
export interface SpecialistMethodSignoff extends ApprovalBase {
  readonly kind: 'specialist_method_signoff';
  readonly methodologyRef: string;
  readonly reviewScope: string;
}
export interface EthicsApproval extends ApprovalBase {
  readonly kind: 'ethics_approval';
  /** The kind of authority, e.g. "institutional research ethics committee" (no names). */
  readonly authority: string;
  readonly approvalScope: string;
  readonly studyVersion: string;
  readonly participantArrangementsRef: string;
  readonly dataArrangementsRef: string;
  readonly consentRequired: true;
  readonly withdrawalRequired: true;
}
export interface PilotEvaluation extends ApprovalBase {
  readonly kind: 'pilot_evaluation';
  readonly protocolRef: string;
  readonly pilotScope: string;
  readonly pilotFrom: string;
  readonly pilotTo: string;
  readonly evaluationReportRef: string;
  readonly specialistReviewRef: string;
  /** Only 'supports_release' allows release. */
  readonly outcome: 'supports_release' | 'does_not_support_release' | 'inconclusive';
  /** approvalId of the ethics approval the pilot ran under. */
  readonly ethicsApprovalId: string;
}
export interface ReleaseAuthorisation extends ApprovalBase {
  readonly kind: 'release_authorisation';
  readonly releaseVersion: string;
  readonly prerequisiteApprovalIds: Readonly<{ specialist_method_signoff: string; ethics_approval: string; pilot_evaluation: string }>;
  readonly restrictions: readonly string[];
}
export type GovernanceApproval = SpecialistMethodSignoff | EthicsApproval | PilotEvaluation | ReleaseAuthorisation;

export interface GovernanceRevocation {
  readonly revokesApprovalId: string;
  readonly revokedOn: string;
  readonly byRole: GovernanceRole;
  readonly evidenceRef: string;
}

const ID = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/;
const HASH = /^[0-9a-f]{64}$/;
const VERSION = /^[0-9]+\.[0-9]+\.[0-9]+$/;

const isId = (v: unknown): v is string => typeof v === 'string' && v.length <= 64 && ID.test(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 500;
const isDate = (v: unknown): v is string => typeof v === 'string' && isValidCalendarDate(v);
const isTextList = (v: unknown): v is readonly string[] => Array.isArray(v) && v.every(isText);

/** Form problems of one approval record (empty when well-formed). */
function recordProblems(r: unknown, asOf: string): { kind: GovernanceKind | undefined; id: string | undefined; problems: string[] } {
  if (!isRecord(r)) return { kind: undefined, id: undefined, problems: ['an approval record is not an object'] };
  const kind = (GOVERNANCE_KINDS as readonly unknown[]).includes(r.kind) ? (r.kind as GovernanceKind) : undefined;
  const id = isId(r.approvalId) ? r.approvalId : undefined;
  const where = `approval ${id ?? '(no valid approvalId)'}`;
  const p: string[] = [];
  if (kind === undefined) return { kind, id, problems: [`${where}: unknown kind`] };
  if (id === undefined) p.push(`${where}: approvalId is missing or malformed`);
  if (!(GOVERNANCE_ROLES as readonly unknown[]).includes(r.approvedByRole)) p.push(`${where}: responsible role is missing or unknown`);
  else if (!(REQUIRED_APPROVER[kind] as readonly unknown[]).includes(r.approvedByRole)) p.push(`${where}: a ${LABEL[kind]} must be given by ${REQUIRED_APPROVER[kind].join(' or ')}, not ${String(r.approvedByRole)}`);
  if (!isDate(r.approvedOn)) p.push(`${where}: approval date is missing or not a real YYYY-MM-DD date`);
  else if (r.approvedOn > asOf) p.push(`${where}: approval date ${r.approvedOn} is in the future`);
  if (!isId(r.evidenceRef)) p.push(`${where}: evidence reference is missing or malformed`);
  if (typeof r.bankHash !== 'string' || !HASH.test(r.bankHash)) p.push(`${where}: question-bank hash is missing or malformed`);
  if (r.validUntil !== undefined) {
    if (!isDate(r.validUntil)) p.push(`${where}: validUntil is not a real YYYY-MM-DD date`);
    else if (r.validUntil < asOf) p.push(`${where}: expired on ${r.validUntil}`);
    else if (isDate(r.approvedOn) && r.validUntil < r.approvedOn) p.push(`${where}: validUntil is before the approval date`);
  }
  if (!isTextList(r.conditions)) p.push(`${where}: conditions must be a list of statements (it may be empty)`);
  const need = (field: string, ok: (v: unknown) => boolean): void => {
    if (!ok(r[field])) p.push(`${where}: ${field} is missing or malformed`);
  };
  switch (kind) {
    case 'specialist_method_signoff':
      need('methodologyRef', isId);
      need('reviewScope', isText);
      break;
    case 'ethics_approval':
      need('authority', isText);
      need('approvalScope', isText);
      need('studyVersion', isText);
      need('participantArrangementsRef', isId);
      need('dataArrangementsRef', isId);
      if (r.consentRequired !== true) p.push(`${where}: consent must be required`);
      if (r.withdrawalRequired !== true) p.push(`${where}: withdrawal must be possible`);
      break;
    case 'pilot_evaluation':
      need('protocolRef', isId);
      need('pilotScope', isText);
      need('pilotFrom', isDate);
      need('pilotTo', isDate);
      need('evaluationReportRef', isId);
      need('specialistReviewRef', isId);
      need('ethicsApprovalId', isId);
      if (r.outcome !== 'supports_release') p.push(`${where}: the pilot evaluation does not support release (outcome ${String(r.outcome)})`);
      if (isDate(r.pilotFrom) && isDate(r.pilotTo)) {
        if (r.pilotFrom > r.pilotTo) p.push(`${where}: the pilot ends before it starts`);
        if (isDate(r.approvedOn) && r.pilotTo > r.approvedOn) p.push(`${where}: the pilot was evaluated before it ended`);
      }
      break;
    case 'release_authorisation': {
      if (typeof r.releaseVersion !== 'string' || !VERSION.test(r.releaseVersion)) p.push(`${where}: releaseVersion is missing or not MAJOR.MINOR.PATCH`);
      const pre = r.prerequisiteApprovalIds;
      if (!isRecord(pre) || !isId(pre.specialist_method_signoff) || !isId(pre.ethics_approval) || !isId(pre.pilot_evaluation)) p.push(`${where}: prerequisite approval IDs are missing or malformed`);
      if (!isTextList(r.restrictions)) p.push(`${where}: restrictions must be a list of statements (it may be empty)`);
      break;
    }
  }
  return { kind, id, problems: p };
}

function revocationProblems(r: unknown, asOf: string): string[] {
  if (!isRecord(r)) return ['a revocation record is not an object'];
  const p: string[] = [];
  if (!isId(r.revokesApprovalId)) p.push('a revocation names no valid approvalId');
  if (!isDate(r.revokedOn)) p.push('a revocation has no real date');
  else if (r.revokedOn > asOf) p.push(`a revocation is dated in the future (${r.revokedOn})`);
  if (!(GOVERNANCE_ROLES as readonly unknown[]).includes(r.byRole)) p.push('a revocation has no known role');
  if (!isId(r.evidenceRef)) p.push('a revocation has no valid evidence reference');
  return p;
}

/**
 * Every reason the governance records do not make `bankHash` eligible for student release
 * (empty when they do). Pure: the gate calls it only through governanceProblems, with the
 * module constants, so no caller can supply a weaker record.
 */
export function evaluateGovernance(records: unknown, revocations: unknown, bankHash: string | undefined, asOf: string): string[] {
  try {
    if (!Array.isArray(records) || !Array.isArray(revocations)) return ['BLOCKED: the release-governance records are malformed (Policy B)'];
    if (records.length === 0) return ['BLOCKED: no release-governance approval is recorded (Policy B needs specialist sign-off, ethics approval, pilot evaluation and final release authorisation)'];
    if (bankHash === undefined) return ['BLOCKED: the question bank was not identified, so no governance approval can apply to it (Policy B)'];
    const problems: string[] = [];
    const revoked = new Set<string>();
    for (const rv of revocations) {
      const rp = revocationProblems(rv, asOf);
      problems.push(...rp.map((m) => `BLOCKED: ${m} (Policy B)`));
      if (rp.length === 0) revoked.add((rv as GovernanceRevocation).revokesApprovalId);
    }
    const ids = new Set<string>();
    const refs = new Set<string>();
    const active = new Map<GovernanceKind, GovernanceApproval[]>();
    for (const r of records) {
      const { kind, id, problems: rp } = recordProblems(r, asOf);
      problems.push(...rp.map((m) => `BLOCKED: ${m} (Policy B)`));
      if (id !== undefined) {
        if (ids.has(id)) problems.push(`BLOCKED: approvalId ${id} is used more than once (Policy B)`);
        ids.add(id);
      }
      const ref = isRecord(r) ? r.evidenceRef : undefined;
      if (isId(ref)) {
        if (refs.has(ref)) problems.push(`BLOCKED: evidence reference ${ref} is cited by more than one approval (Policy B)`);
        refs.add(ref);
      }
      if (kind === undefined || id === undefined || rp.length > 0 || revoked.has(id)) continue;
      const a = r as GovernanceApproval;
      if (a.bankHash !== bankHash) {
        problems.push(`BLOCKED: approval ${id} (${LABEL[kind]}) is for a different question-bank version; an approval never carries over to a changed bank (Policy B)`);
        continue;
      }
      active.set(kind, [...(active.get(kind) ?? []), a]);
    }
    for (const rv of revocations) {
      if (isRecord(rv) && isId(rv.revokesApprovalId) && !ids.has(rv.revokesApprovalId)) problems.push(`BLOCKED: a revocation names an unknown approval ${rv.revokesApprovalId} (Policy B)`);
    }
    const one = {} as Partial<Record<GovernanceKind, GovernanceApproval>>;
    for (const kind of GOVERNANCE_KINDS) {
      const list = active.get(kind) ?? [];
      if (list.length === 0) problems.push(`BLOCKED: no valid ${LABEL[kind]} is recorded for this question bank (Policy B)`);
      else if (list.length > 1) problems.push(`BLOCKED: more than one active ${LABEL[kind]} is recorded for this question bank; revoke all but one (Policy B)`);
      else one[kind] = list[0];
    }
    const spec = one.specialist_method_signoff as SpecialistMethodSignoff | undefined;
    const eth = one.ethics_approval as EthicsApproval | undefined;
    const pilot = one.pilot_evaluation as PilotEvaluation | undefined;
    const rel = one.release_authorisation as ReleaseAuthorisation | undefined;
    if (pilot !== undefined && eth !== undefined) {
      if (pilot.ethicsApprovalId !== eth.approvalId) problems.push(`BLOCKED: pilot evaluation ${pilot.approvalId} did not run under the active ethics approval (Policy B)`);
      if (pilot.pilotFrom < eth.approvedOn) problems.push(`BLOCKED: the pilot started before the ethics approval (Policy B)`);
    }
    if (rel !== undefined) {
      const pre = rel.prerequisiteApprovalIds;
      for (const [kind, a] of [['specialist_method_signoff', spec], ['ethics_approval', eth], ['pilot_evaluation', pilot]] as const) {
        if (a === undefined || pre[kind] !== a.approvalId) problems.push(`BLOCKED: release authorisation ${rel.approvalId} does not cite the active ${LABEL[kind]} (Policy B)`);
        else if (a.approvedOn > rel.approvedOn) problems.push(`BLOCKED: release authorisation ${rel.approvalId} predates the ${LABEL[kind]} it cites (Policy B)`);
      }
    }
    return problems;
  } catch {
    return ['BLOCKED: the release-governance records could not be evaluated (Policy B)'];
  }
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Governance problems for the bank `bankHash`, using the repository's records only (no parameter for them). */
export function governanceProblems(bankHash: string | undefined): string[] {
  return evaluateGovernance(RELEASE_GOVERNANCE, GOVERNANCE_REVOCATIONS, bankHash, today());
}

/**
 * Eligibility, not access: true only when every Policy B approval is in place for this bank.
 * Student access additionally needs every existing gate check (expert review, released bank)
 * and an approved student entry point (D14-3, deferred).
 */
export function governanceEligibility(bankHash: string | undefined): Readonly<{ eligible: boolean; problems: readonly string[] }> {
  const problems = governanceProblems(bankHash);
  return Object.freeze({ eligible: problems.length === 0, problems: Object.freeze(problems) });
}
