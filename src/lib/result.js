/** Reads the engine's ResultView. Shared by the server and the pages; it interprets nothing. */
const LEADING_GROUPS = ['leading_stronger', 'leading_promising'];

export const leadingGroups = (result) => result.groups.filter((group) => LEADING_GROUPS.includes(group.id));

/** The careers a result puts forward. The engine's "early signs" are not among them. */
export const leadingCareers = (result) => leadingGroups(result).flatMap((group) => group.careers);

/** Was this result made with the draft questions? Saved with the result, so an old test result stays marked. */
export const isTestResult = (result) => result.mode === 'demonstration';

/**
 * The result that counts: the newest survey that the ENGINE ended, after however many questions (often 47 to 49). One in
 * progress, or stopped by the student before the closing questions, never hides it.
 * `attempts` are the student's own, newest first.
 */
export const latestCompleted = (attempts) => attempts.find(({ status }) => status === 'completed') ?? null;

/** The newest survey with a result, also one that the student ended early. The waiting time counts from its end. */
export const latestFinished = (attempts) => attempts.find(({ status }) => status === 'completed' || status === 'stopped_early') ?? null;

/** One line for a card. Without a direction it is the engine's own headline, if there is one. */
export function resultTitle(careers, headline) {
  if (careers.length === 0) return headline ?? 'No direction stands out yet';
  return careers.length <= 2 ? careers.map((career) => career.name).join(' & ') : `${careers.length} career directions`;
}
