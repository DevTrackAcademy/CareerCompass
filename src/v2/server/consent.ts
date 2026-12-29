/**
 * DevTrack V2 — the approved consent text for student sessions (mega missions 26-28).
 *
 * NULL = BLOCKED. Consent wording must come from the responsible ethics body (register D-1 to D-7); none
 * exists. While this is null, the service refuses every student session, whatever the release gate says.
 * Never put draft wording here: drafts live in docs/v2/M24/ and are marked as drafts.
 */
export interface ApprovedConsent {
  /** Short label stored with each session, for example "consent-v1". */
  readonly version: string;
  /** The approved statements, shown word for word. */
  readonly statements: readonly string[];
}

export const APPROVED_CONSENT: ApprovedConsent | null = null;
