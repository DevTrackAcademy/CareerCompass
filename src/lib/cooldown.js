/** The time a student waits between two surveys. The pages and the server use the same limits; the server decides (src/server/assessment/cooldown.js). */
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** Counts until a Super Admin saves another number. */
export const DEFAULT_COOLDOWN_DAYS = 30;
/** With 0 there is no wait. */
export const MAX_COOLDOWN_DAYS = 365;
export const MIN_REASON_LENGTH = 5;
export const MAX_REASON_LENGTH = 300;

/** When the next survey may start: whole days of 24 hours after the last one ended. */
export const addDays = (date, days) => new Date(date.getTime() + days * DAY);

/** For example "30 days", or "5 hours" on the last day. Rounded up, so it never promises too much. */
export function remainingText(until, now) {
  const left = until.getTime() - now.getTime();
  const [count, unit] = left > DAY ? [Math.ceil(left / DAY), 'day'] : [Math.ceil(left / HOUR), 'hour'];
  return left <= HOUR ? 'less than 1 hour' : `${count} ${unit}${count === 1 ? '' : 's'}`;
}
