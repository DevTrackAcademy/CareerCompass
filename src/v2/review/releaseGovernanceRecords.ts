/**
 * DevTrack V2 — the release-governance approvals (Policy B; approved D18-1/D18-2, implemented mega mission 21).
 *
 * EMPTY = BLOCKED. While these lists are empty, no question bank is eligible for student
 * release. An entry may be added only when the responsible role has actually decided,
 * with a dated decision record kept outside the repository (M12_DECISION_RECORD_TEMPLATE.md).
 * Never add an entry to make a test or a demo pass: tests replace this module with vi.mock.
 *
 * Roles and reference codes only: never names, e-mail addresses or signatures.
 */
import type { GovernanceApproval, GovernanceRevocation } from './releaseGovernance.ts';

/** Approvals, append-only: an approval is withdrawn by adding a revocation, never by editing or deleting it. */
export const RELEASE_GOVERNANCE: readonly GovernanceApproval[] = Object.freeze([]);

/** Revocations, append-only. A revoked approval no longer counts. */
export const GOVERNANCE_REVOCATIONS: readonly GovernanceRevocation[] = Object.freeze([]);
