/**
 * Storage for assessment attempts. SERVER ONLY. It keeps records in order and never interprets an answer: the engine
 * decides questions, completion and results. assessment.js connects the two.
 */
import { and, asc, eq, gt, inArray, isNull, lte, max, sql } from 'drizzle-orm';
import { leadingCareers } from '../../lib/result.js';
import { assessmentAnswer, assessmentAttempt, assessmentException, assessmentRelease, assessmentResult, auditLog, userProfile } from '../db/schema/index.js';
import { expireExceptions, isOpenException, readCooldowns } from './cooldown.js';

const DAY = 24 * 60 * 60 * 1000;
/** Idle time before an unfinished attempt expires. */
export const RESUME_MS = 30 * DAY;
/** Further time before the answers of an expired or superseded attempt are removed. */
export const RETENTION_MS = 30 * DAY;

const DISCARDED = ['expired', 'superseded'];
/**
 * When an attempt was last changed, and also its version: each change makes it later, even within the same millisecond.
 * Whoever saves something that was worked out from the answers passes the `updatedAt` of the attempt they had loaded.
 */
const changedAt = (now) => sql`greatest(${now.toISOString()}::timestamptz, ${assessmentAttempt.updatedAt} + interval '1 millisecond')`;
const isVersion = (version) => version && eq(assessmentAttempt.updatedAt, version);
const owned = (attemptId, userId) => and(eq(assessmentAttempt.id, attemptId), eq(assessmentAttempt.userId, userId));

/** Saves a release the first time it is used and returns its ID. An existing release is never changed. */
export async function ensureRelease(db, release) {
  await db.insert(assessmentRelease).values(release).onConflictDoNothing();
  const [saved] = await db.select({ id: assessmentRelease.id, compatibilityKey: assessmentRelease.compatibilityKey }).from(assessmentRelease)
    .where(and(eq(assessmentRelease.fingerprint, release.fingerprint), eq(assessmentRelease.engineVersion, release.engineVersion)));
  if (saved.compatibilityKey !== release.compatibilityKey) throw new Error('This release is already saved with a different compatibility key. Raise the engine version.');
  return saved.id;
}

/**
 * Starts an attempt, or returns the one already in progress, or only `waitUntil` while the student has to wait.
 * `attempt` holds the engine's id, seed and consentVersion. The database refuses it if the student has not accepted the
 * notice `termsVersion`.
 *
 * The lock below makes the starts of one student follow each other, so an exception lets exactly one of them through. It
 * is used up together with the new attempt or not at all. One that is still unused when the wait is over has expired: it
 * is closed here, so that nobody can save it up for the wait after this survey.
 */
export async function startAttempt(db, { userId, releaseId, attempt, termsVersion, now = new Date() }) {
  return db.transaction(async (tx) => {
    // One start at a time per student.
    await tx.select({ id: userProfile.userId }).from(userProfile).where(eq(userProfile.userId, userId)).for('update');
    await expireAttempts(tx, { now, userId });
    const [active] = await tx.select().from(assessmentAttempt).where(and(eq(assessmentAttempt.userId, userId), eq(assessmentAttempt.status, 'in_progress')));
    if (active) return { created: false, attempt: active };
    await expireExceptions(tx, { which: eq(assessmentException.userId, userId), now });
    const [{ waitUntil, exception }] = await readCooldowns(tx, eq(userProfile.userId, userId), now);
    // Locked, because a Super Admin could be revoking it at this moment.
    const [allowed] = exception ? await tx.select({ id: assessmentException.id }).from(assessmentException).where(and(eq(assessmentException.id, exception.id), isOpenException)).for('update') : [];
    if (waitUntil && !allowed) return { created: false, waitUntil };
    const [{ last }] = await tx.select({ last: max(assessmentAttempt.attemptNumber) }).from(assessmentAttempt).where(eq(assessmentAttempt.userId, userId));
    const [created] = await tx.insert(assessmentAttempt).values({
      id: attempt.id,
      seed: attempt.seed,
      consentVersion: attempt.consentVersion ?? null,
      termsVersion,
      userId,
      releaseId,
      attemptNumber: (last ?? 0) + 1,
      createdAt: now,
      updatedAt: now,
      expiresAt: new Date(now.getTime() + RESUME_MS),
    }).returning();
    if (allowed) {
      await tx.update(assessmentException).set({ attemptId: created.id }).where(eq(assessmentException.id, allowed.id));
      // The attempt is not linked: PostgreSQL cannot delete a login that one row names as both actor and target beside its attempt.
      await tx.insert(auditLog).values({ actorUserId: userId, action: 'exception.use', targetUserId: userId, details: { exceptionId: allowed.id, attemptId: created.id } });
    }
    return { created: true, attempt: created };
  });
}

/** One student's attempt with its answers in order, or undefined. */
export async function loadAttempt(db, { attemptId, userId }) {
  return db.query.assessmentAttempt.findFirst({ where: owned(attemptId, userId), with: { answers: { orderBy: asc(assessmentAnswer.position) } } });
}

/** The student's attempt in progress with its answers in order, or undefined. */
export async function loadActiveAttempt(db, { userId }) {
  return db.query.assessmentAttempt.findFirst({
    where: and(eq(assessmentAttempt.userId, userId), eq(assessmentAttempt.status, 'in_progress')),
    with: { answers: { orderBy: asc(assessmentAnswer.position) } },
  });
}

/** Saves one answer. See saveAnswers. */
export const saveAnswer = (db, { answer, ...input }) => saveAnswers(db, { ...input, answers: [answer] });

/**
 * Saves the next answers in order, and the result if the last one ended the survey, in a single transaction. It is one
 * answer, except when "Finish now" skips the closing questions.
 *
 * It saves only if `position` is still the next one, no earlier answer was changed since `version`, and the attempt has not
 * moved to another release. Otherwise it returns false and changes nothing: load the attempt again and let the engine say
 * whether it was a repeat or a conflict.
 *
 * @param {{ attemptId: string, userId: string, releaseId: string, version?: Date, position: number, answers: object[], status: 'in_progress' | 'completed', result?: object, stageInsights?: object, now?: Date }} input
 */
export async function saveAnswers(db, { attemptId, userId, releaseId, version, position, answers, status, result, stageInsights, now = new Date() }) {
  if (status !== 'in_progress' && status !== 'completed') throw new Error('An answer leaves an attempt in progress or completed.');
  if ((status === 'completed') !== (result !== undefined)) throw new Error('A completed attempt needs its result, and an unfinished one has none.');
  return db.transaction(async (tx) => {
    const [row] = await tx.update(assessmentAttempt).set({
      answerCount: position + answers.length,
      status,
      updatedAt: changedAt(now),
      expiresAt: new Date(now.getTime() + RESUME_MS),
      closedAt: status === 'completed' ? now : null,
    }).where(and(
      owned(attemptId, userId),
      eq(assessmentAttempt.status, 'in_progress'),
      eq(assessmentAttempt.answerCount, position),
      eq(assessmentAttempt.releaseId, releaseId),
      isVersion(version),
      gt(assessmentAttempt.expiresAt, now),
    )).returning({ id: assessmentAttempt.id });
    if (!row) return false;
    await tx.insert(assessmentAnswer).values(answers.map((answer, i) => ({
      attemptId, position: position + i, releaseId, itemId: answer.itemId, status: answer.status,
      category: answer.category ?? null, optionId: answer.optionId ?? null, answeredAt: now,
    })));
    if (result) await insertResult(tx, attemptId, result, stageInsights, now);
    return true;
  });
}

/**
 * Puts the answers of a survey in progress in place of the saved ones, after the student changed one of them. `attempt` is
 * the attempt as it was loaded. A row that is the same object in `attempt.answers` and `answers`, at the same position,
 * is not touched. One that moved to another position keeps its time.
 *
 * Returns false and changes nothing if the attempt changed after it was loaded.
 */
export async function replaceAnswers(db, { attempt, answers, now = new Date() }) {
  const isKept = (_, i) => answers[i] !== undefined && answers[i] === attempt.answers[i];
  const removed = attempt.answers.filter((answer, i) => !isKept(answer, i)).map(({ position }) => position);
  const added = answers.map((answer, position) => ({ answer, position })).filter(({ answer, position }) => !isKept(answer, position));
  return db.transaction(async (tx) => {
    const [row] = await tx.update(assessmentAttempt).set({
      answerCount: answers.length,
      updatedAt: changedAt(now),
      expiresAt: new Date(now.getTime() + RESUME_MS),
    }).where(and(
      owned(attempt.id, attempt.userId),
      eq(assessmentAttempt.status, 'in_progress'),
      eq(assessmentAttempt.releaseId, attempt.releaseId),
      eq(assessmentAttempt.updatedAt, attempt.updatedAt),
      gt(assessmentAttempt.expiresAt, now),
    )).returning({ id: assessmentAttempt.id });
    if (!row) return false;
    await tx.delete(assessmentAnswer).where(and(eq(assessmentAnswer.attemptId, attempt.id), inArray(assessmentAnswer.position, removed)));
    await tx.insert(assessmentAnswer).values(added.map(({ answer, position }) => ({
      attemptId: attempt.id, position, releaseId: answer.releaseId ?? attempt.releaseId, itemId: answer.itemId, status: answer.status,
      category: answer.category ?? null, optionId: answer.optionId ?? null, answeredAt: answer.answeredAt ?? now,
    })));
    return true;
  });
}

/** Ends an attempt early with the engine's result. Returns false if it changed after it was loaded. */
export async function finishEarly(db, { attemptId, userId, releaseId, version, answerCount, result, stageInsights, now = new Date() }) {
  return db.transaction(async (tx) => {
    const [row] = await tx.update(assessmentAttempt).set({ status: 'stopped_early', updatedAt: changedAt(now), closedAt: now }).where(and(
      owned(attemptId, userId),
      eq(assessmentAttempt.status, 'in_progress'),
      eq(assessmentAttempt.answerCount, answerCount),
      eq(assessmentAttempt.releaseId, releaseId),
      isVersion(version),
      gt(assessmentAttempt.expiresAt, now),
    )).returning({ id: assessmentAttempt.id });
    if (!row) return false;
    await insertResult(tx, attemptId, result, stageInsights, now);
    return true;
  });
}

/** The stage insights lie beside the engine's fields in the same record, so both are saved together and never change. */
const insertResult = (tx, attemptId, result, stageInsights, now) => tx.insert(assessmentResult).values({
  attemptId,
  result: stageInsights ? { ...result, stageInsights } : result,
  suggestsDirections: result.suggestsDirections,
  leadingCareerIds: leadingCareers(result).map((career) => career.id),
  createdAt: now,
});

/**
 * Moves an unfinished attempt to a newer release that differs only in question wording. Saved answers keep the release
 * the student saw.
 *
 * `verifyReplay({ attempt, answers, from, to })` is required. It must replay the saved answers with the engine under
 * the new release, and return true only if every question matches. NOT ENABLED: no code calls this until that check
 * exists (Phase 6).
 *
 * @returns {Promise<'moved' | 'incompatible' | 'not_active'>}
 */
export async function moveAttempt(db, { attemptId, userId, releaseId, verifyReplay }) {
  if (typeof verifyReplay !== 'function') throw new Error('An attempt cannot move without a replay check.');
  return db.transaction(async (tx) => {
    const [attempt] = await tx.select().from(assessmentAttempt).where(and(owned(attemptId, userId), eq(assessmentAttempt.status, 'in_progress'))).for('update');
    if (!attempt) return 'not_active';
    if (attempt.releaseId === releaseId) return 'moved';
    const releases = await tx.select().from(assessmentRelease).where(inArray(assessmentRelease.id, [attempt.releaseId, releaseId]));
    const from = releases.find((release) => release.id === attempt.releaseId);
    const to = releases.find((release) => release.id === releaseId);
    if (!to || from.compatibilityKey !== to.compatibilityKey || from.engineVersion !== to.engineVersion || from.mode !== to.mode || from.policyHash !== to.policyHash) return 'incompatible';
    const answers = await tx.select().from(assessmentAnswer).where(eq(assessmentAnswer.attemptId, attemptId)).orderBy(asc(assessmentAnswer.position));
    if ((await verifyReplay({ attempt, answers, from, to })) !== true) return 'incompatible';
    await tx.update(assessmentAttempt).set({ releaseId }).where(eq(assessmentAttempt.id, attemptId));
    return 'moved';
  });
}

/** Closes an unfinished attempt that cannot continue on the current release. */
export async function supersedeAttempt(db, { attemptId, userId, now = new Date() }) {
  const rows = await db.update(assessmentAttempt).set({ status: 'superseded', updatedAt: now, closedAt: now })
    .where(and(owned(attemptId, userId), eq(assessmentAttempt.status, 'in_progress'))).returning({ id: assessmentAttempt.id });
  return rows.length === 1;
}

/** Marks idle attempts as expired: one student's, or everyone's. */
export async function expireAttempts(db, { now = new Date(), userId } = {}) {
  const rows = await db.update(assessmentAttempt)
    // The moment it expired, not the moment we noticed, so that retention is not extended.
    .set({ status: 'expired', updatedAt: now, closedAt: sql`${assessmentAttempt.expiresAt}` })
    .where(and(eq(assessmentAttempt.status, 'in_progress'), lte(assessmentAttempt.expiresAt, now), userId ? eq(assessmentAttempt.userId, userId) : undefined))
    .returning({ id: assessmentAttempt.id });
  return rows.length;
}

/** Removes the answers of attempts that expired or were superseded more than 30 days ago. The attempt itself stays. */
export async function purgeDiscardedAnswers(db, { now = new Date() } = {}) {
  return db.transaction(async (tx) => {
    const rows = await tx.update(assessmentAttempt).set({ answersPurgedAt: now }).where(and(
      inArray(assessmentAttempt.status, DISCARDED),
      isNull(assessmentAttempt.answersPurgedAt),
      lte(assessmentAttempt.closedAt, new Date(now.getTime() - RETENTION_MS)),
    )).returning({ id: assessmentAttempt.id });
    if (rows.length > 0) await tx.delete(assessmentAnswer).where(inArray(assessmentAnswer.attemptId, rows.map((row) => row.id)));
    return rows.length;
  });
}
