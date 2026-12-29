/**
 * When a student may start the next survey. SERVER ONLY. The start itself (store.js), the student's pages and the Super
 * Admin's lists all read it here, so they cannot disagree.
 *
 * The wait counts from the end of the last survey that gave a result: completed, or finished early. A survey that
 * expired gave none, so it neither starts a wait nor ends one. One that was replaced because the questions changed was
 * already allowed to start, so the student may start again at once, as before.
 *
 * An exception belongs to the wait in which it was given. When that wait ends, an unused one has expired, and it never
 * shortens a later wait.
 */
import { and, eq, inArray, isNull, max, sql } from 'drizzle-orm';
import { addDays, DEFAULT_COOLDOWN_DAYS } from '../../lib/cooldown.js';
import { assessmentAttempt, assessmentException, assessmentSetting, auditLog, userProfile } from '../db/schema/index.js';

/** Neither used nor ended. Its wait may be over all the same, so call expireExceptions first or read it with readCooldowns. */
export const isOpenException = and(isNull(assessmentException.attemptId), isNull(assessmentException.revokedAt));

/** The number of days that applies now, to everyone, also to surveys that have already ended. */
export async function readCooldownDays(db) {
  const [row] = await db.select({ days: assessmentSetting.cooldownDays }).from(assessmentSetting);
  return row?.days ?? DEFAULT_COOLDOWN_DAYS;
}

/**
 * For each student of `which` (a condition on user_profile): is a survey in progress, until when must the student wait,
 * if at all, and is there an exception that can be used now? One whose wait is over is never returned.
 * @returns {Promise<{ userId: string, inProgress: boolean, waitUntil: Date | null, exception: { id: string, reason: string, createdAt: Date } | null }[]>}
 */
export async function readCooldowns(db, which, now = new Date()) {
  const days = await readCooldownDays(db);
  const newest = (column) => sql`(array_agg(${column} order by ${assessmentAttempt.attemptNumber} desc))[1]`.mapWith(column);
  const rows = await db.select({
    userId: userProfile.userId,
    status: newest(assessmentAttempt.status),
    expiresAt: newest(assessmentAttempt.expiresAt),
    endedAt: sql`max(${assessmentAttempt.closedAt}) filter (where ${assessmentAttempt.status} in ('completed', 'stopped_early'))`.mapWith(assessmentAttempt.closedAt),
    exception: { id: assessmentException.id, reason: assessmentException.reason, createdAt: assessmentException.createdAt },
  }).from(userProfile)
    .leftJoin(assessmentAttempt, eq(assessmentAttempt.userId, userProfile.userId))
    .leftJoin(assessmentException, and(eq(assessmentException.userId, userProfile.userId), isOpenException))
    .where(which).groupBy(userProfile.userId, assessmentException.id);
  return rows.map(({ userId, status, expiresAt, endedAt, exception }) => {
    const inProgress = status === 'in_progress' && expiresAt > now;
    const until = inProgress || status === 'superseded' || !endedAt ? null : addDays(endedAt, days);
    const waitUntil = until > now ? until : null;
    return { userId, inProgress, waitUntil, exception: waitUntil && exception };
  });
}

/**
 * Ends the unused exceptions whose wait is over: those that fit `which` (a condition on assessment_exception), or all.
 * This makes the expiry final before a new wait can begin, so call it before a start and around every change of the
 * number of days. `revokedAt` becomes the end of the wait, and the entry in the audit log has no actor.
 */
export async function expireExceptions(tx, { which, now = new Date() } = {}) {
  const days = await readCooldownDays(tx);
  const lastEnd = tx.select({ at: max(assessmentAttempt.closedAt) }).from(assessmentAttempt)
    .where(and(eq(assessmentAttempt.userId, assessmentException.userId), inArray(assessmentAttempt.status, ['completed', 'stopped_early'])));
  const end = sql`(${lastEnd}) + ${days}::int * interval '24 hours'`;
  const expired = await tx.update(assessmentException).set({ revokedAt: end })
    .where(and(isOpenException, which, sql`${end} <= ${now.toISOString()}::timestamptz`))
    .returning({ id: assessmentException.id, userId: assessmentException.userId });
  if (expired.length > 0) await tx.insert(auditLog).values(expired.map(({ id, userId }) => ({ action: 'exception.revoke', targetUserId: userId, details: { exceptionId: id, expired: true } })));
}
