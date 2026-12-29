/**
 * Checks the shape of untrusted request bodies. Each function returns the checked input, or undefined. Unknown fields
 * are refused. The first two follow parseStart and parseAnswer in the engine's httpApp.ts, which cannot be imported
 * here without its web server; tests/app/api.test.js checks that they agree.
 */
import { CONSENT_VERSION } from '../../v2/server/assessmentService.ts';
import { cleanRole, isSameRole, MAX_ROLES } from '../../lib/career-roles.js';
import { FEEDBACK_TYPES } from './assessment.js';

const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const onlyKeys = (value, ...keys) => isRecord(value) && Object.keys(value).every((key) => keys.includes(key));

export function parseStart(body) {
  if (!onlyKeys(body, 'acknowledged', 'consentVersion') || body.acknowledged !== true) return undefined;
  if (body.consentVersion === undefined) return { acknowledged: true };
  return typeof body.consentVersion === 'string' && CONSENT_VERSION.test(body.consentVersion) ? { acknowledged: true, consentVersion: body.consentVersion } : undefined;
}

export function parseAnswer(body) {
  if (!onlyKeys(body, 'position', 'itemId', 'status', 'value')) return undefined;
  const { position, itemId, status, value } = body;
  if (!Number.isInteger(position) || position < 0 || position > 49) return undefined;
  if (typeof itemId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(itemId)) return undefined;
  if (status === 'answered') return typeof value === 'string' && value.length > 0 && value.length <= 100 ? { position, itemId, status, value } : undefined;
  if (status === 'skipped' || status === 'not_tried_yet') return Object.hasOwn(body, 'value') ? undefined : { position, itemId, status };
  return undefined;
}

/** Another answer to an earlier question. `removes` is how many answers the student has agreed to lose. */
export function parseChange(body) {
  if (!isRecord(body)) return undefined;
  const { removes = 0, ...rest } = body;
  const answer = parseAnswer(rest);
  return answer && Number.isInteger(removes) && removes >= 0 && removes <= 50 ? { ...answer, removes } : undefined;
}

/** The position in an address, or undefined. */
export const parsePosition = (text) => (/^\d{1,2}$/.test(text) ? Number(text) : undefined);

/** Finishing needs no input. */
export const parseNothing = (body) => (onlyKeys(body) ? {} : undefined);

/** There is no field for free text: a suggested career role that is too long is refused, never cut. */
export function parseFeedback(body) {
  if (!onlyKeys(body, 'responseType', 'preferredCareerIds', 'suggestedRoles')) return undefined;
  const { responseType, preferredCareerIds, suggestedRoles } = body;
  if (!FEEDBACK_TYPES.includes(responseType)) return undefined;
  if (!Array.isArray(preferredCareerIds) || preferredCareerIds.length > 16 || !preferredCareerIds.every((id) => typeof id === 'string')) return undefined;
  if (!Array.isArray(suggestedRoles) || suggestedRoles.length > MAX_ROLES) return undefined;
  const roles = suggestedRoles.map(cleanRole);
  if (roles.includes(null)) return undefined;
  return {
    responseType,
    preferredCareerIds: [...new Set(preferredCareerIds)],
    suggestedRoles: roles.filter((role, i) => roles.findIndex((other) => isSameRole(other, role)) === i),
  };
}
