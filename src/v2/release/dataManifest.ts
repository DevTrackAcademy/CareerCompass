/**
 * DevTrack V2 — deterministic fingerprints of the release-critical DATA (mega mission 22).
 *
 * Policy B binds approvals to the question bank only (questionBankHash). This module fingerprints the
 * other data that decides what a student sees or how it is interpreted, one component at a time, so a
 * reviewer can see WHICH part changed.
 *
 * It is a report and a session-version check. It is NOT wired into the release gate: binding approvals
 * to more than the question bank changes the approved Policy B specification (D18-2) and needs an owner
 * decision (D22-1). Source code is fingerprinted separately (src/v2/cli/releaseManifest.ts), because that
 * needs file access.
 */
import { ADAPTIVE_REPORT_VERSION } from '../adaptive/report.ts';
import { PROPOSED_SIMILARITY_CLUSTERS } from '../adaptive/items.ts';
import type { SelectionPolicy } from '../adaptive/policy.ts';
import { RESPONSE_QUALITY_RULES, RESPONSE_QUALITY_VERSION } from '../adaptive/responseQuality.ts';
import { CAREER_GUIDE, COMPARISON_PAIRS, RELATED_CAREER_GROUPS } from '../content/careerGuide.ts';
import { questionBankHash } from '../review/reviewIntegrity.ts';

export const DATA_MANIFEST_VERSION = 'v2-data-manifest-0.1';

export const DATA_COMPONENTS = Object.freeze(['questionBank', 'careerConfiguration', 'similarityClusters', 'selectionPolicy', 'responseQualityRules', 'careerGuide'] as const);
export type DataComponent = (typeof DATA_COMPONENTS)[number];

export interface DataManifest {
  readonly version: string;
  /** SHA-256 per component (canonical JSON, keys sorted). `questionBank` equals the Policy B fingerprint. */
  readonly components: Readonly<Record<DataComponent, string>>;
  /** SHA-256 over the version and every component. */
  readonly fingerprint: string;
}

export interface DataManifestInput {
  /** The validated question bank (the same object questionBankHash is applied to by the gate). */
  readonly bank: unknown;
  readonly configuration: unknown;
  readonly policy: SelectionPolicy;
  readonly similarityClusters?: readonly (readonly string[])[];
}

/** SHA-256 of canonical JSON: the existing algorithm, reused rather than reimplemented. */
const sha256Canonical = questionBankHash;

export function buildDataManifest(input: DataManifestInput): DataManifest {
  const components: Record<DataComponent, string> = {
    questionBank: sha256Canonical(input.bank),
    careerConfiguration: sha256Canonical(input.configuration),
    similarityClusters: sha256Canonical(input.similarityClusters ?? PROPOSED_SIMILARITY_CLUSTERS),
    selectionPolicy: sha256Canonical(input.policy),
    responseQualityRules: sha256Canonical({ version: RESPONSE_QUALITY_VERSION, rules: RESPONSE_QUALITY_RULES, report: ADAPTIVE_REPORT_VERSION }),
    careerGuide: sha256Canonical({ guide: CAREER_GUIDE, related: RELATED_CAREER_GROUPS, pairs: COMPARISON_PAIRS }),
  };
  return Object.freeze({
    version: DATA_MANIFEST_VERSION,
    components: Object.freeze(components),
    fingerprint: sha256Canonical({ version: DATA_MANIFEST_VERSION, components }),
  });
}

/** The components that differ between two manifests (empty when identical). */
export function changedComponents(a: DataManifest, b: DataManifest): readonly DataComponent[] {
  return DATA_COMPONENTS.filter((c) => a.components[c] !== b.components[c]);
}
