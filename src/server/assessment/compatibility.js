/**
 * Decides whether two releases differ only in question wording. If they do, an unfinished attempt may move from one
 * to the other (moveAttempt in store.js). Everything else, including question IDs, order, status, scoring links,
 * rules, careers and the engine version, must match exactly.
 */
import { createHash } from 'node:crypto';

/**
 * Raise this when new wording changes what a question MEANS. Software cannot detect that. Raising it makes every
 * unfinished attempt on an older release start again.
 */
export const QUESTION_MEANING_VERSION = 1;

const omit = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));

/** A question without the four fields that hold only wording or count wording changes. */
function withoutWording(question) {
  const rest = omit(question, 'text', 'scenarioContext');
  if (Array.isArray(rest.options)) rest.options = rest.options.map((option) => omit(option, 'label'));
  if (rest.metadata) rest.metadata = omit(rest.metadata, 'version');
  return rest;
}

const sorted = (value) => {
  if (Array.isArray(value)) return value.map(sorted);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sorted(value[key])]));
};

/**
 * @param {{ bank: { questions: object[] }, componentHashes: Record<string, string>, engineVersion: string, meaningVersion?: number }} release
 *   componentHashes are the engine's own (buildDataManifest(...).components).
 */
export function compatibilityKey({ bank, componentHashes, engineVersion, meaningVersion = QUESTION_MEANING_VERSION }) {
  const parts = {
    engineVersion,
    meaningVersion,
    rules: omit(componentHashes, 'questionBank'),
    bank: { ...bank, questions: bank.questions.map(withoutWording) },
  };
  return createHash('sha256').update(JSON.stringify(sorted(parts))).digest('hex');
}
