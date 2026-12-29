/**
 * What a signed-in student can do with assessments. SERVER ONLY.
 *
 * Every function takes the user ID from the login session, and finds an attempt only if it belongs to that user. The one
 * exception is readAnswersAsAdmin.
 * The engine chooses questions, checks answers and writes results; store.js saves them. If a save finds that another
 * request came first, the attempt is loaded again and the engine decides whether the answer is a repeat or a conflict.
 */
import { and, desc, eq, sql } from 'drizzle-orm';
import { ServiceError } from '../../v2/server/assessmentService.ts';
import { remainingText } from '../../lib/cooldown.js';
import { isTestResult, leadingCareers } from '../../lib/result.js';
import { readAnswersAsAdmin } from '../admin/answer-access.js';
import { getDb } from '../db/client.js';
import { assessmentAnswer, assessmentAttempt, assessmentRelease, assessmentResult, feedback, userProfile } from '../db/schema/index.js';
import { consentRequired, hasConsent, TERMS_VERSION } from '../people/consent.js';
import { readCooldownDays, readCooldowns } from './cooldown.js';
import { assessmentMode, createEngine, registrationOpen } from './engine.js';
import { INSIGHTS_FORMAT, STAGES } from './insight.js';
import * as store from './store.js';

export const FEEDBACK_TYPES = ['aligned', 'partial', 'different', 'general_preference'];
const TRIES = 4;

const notFound = () => new ServiceError('SESSION_NOT_FOUND', 'We could not find this survey.');
const expired = () => new ServiceError('SESSION_EXPIRED', 'This survey was not used for 30 days, so it has expired. You can start again.');
const changed = () => new ServiceError('VERSION_CHANGED', 'The questions have changed since you started this survey, so it cannot continue. Please start again.');
const REGISTRATION_CLOSED = 'New surveys are closed at the moment. If you have a survey in progress, you can still continue and finish it.';
const busy = () => new ServiceError('BUSY', 'The survey is busy right now. Your earlier answers are kept. Please try again.');
const coolingDown = () => new ServiceError('SURVEY_COOLDOWN', 'You took a survey not long ago, so a new one cannot start yet. Your dashboard shows the date.');
const notCompleted = () => new ServiceError('SURVEY_NOT_COMPLETED', 'You finished this survey early. Your summary is kept, but feedback is only for surveys that you completed.');
const behind = () => new ServiceError('OUT_OF_ORDER', 'This survey has moved on. Reload to continue from where you were.');
const over = () => new ServiceError('SESSION_FINISHED', 'This survey is finished, so its answers cannot change any more. Your summary is ready.');
const locked = () => new ServiceError('ANSWER_LOCKED', 'You have completed that stage and seen its insight, so this answer can no longer be changed.');
const finished = (attempt) => attempt.status === 'completed' || attempt.status === 'stopped_early';

/** `canStart` says whether new surveys are allowed. It is asked each time and never affects a survey in progress. */
export function createAssessment({ db, mode, canStart = () => true, now = Date.now }) {
  const engine = createEngine(mode, now);
  const { service } = engine;

  /** Refuses while the engine's release gate is closed. Nothing is saved and no attempt is closed. */
  function assertOpen() {
    const { available, message } = service.availability();
    if (!available) throw new ServiceError('RELEASE_BLOCKED', message);
  }

  let release;
  /** The saved release that this process runs. It is saved on first use, and only when the engine is open. */
  function currentRelease() {
    assertOpen();
    release ??= store.ensureRelease(db, engine.release).catch((error) => {
      release = undefined;
      throw error;
    });
    return release;
  }

  /** Why an attempt cannot go on, or undefined. Reading never closes an attempt: startAttempt does. */
  function problem(attempt, releaseId) {
    if (attempt.status === 'expired' || (attempt.status === 'in_progress' && attempt.expiresAt.getTime() <= now())) return expired();
    if (attempt.status === 'superseded' || (attempt.status === 'in_progress' && attempt.releaseId !== releaseId)) return changed();
    return undefined;
  }

  /** The student's attempt, ready for the engine. */
  async function load(attemptId, userId) {
    const releaseId = await currentRelease();
    const attempt = await store.loadAttempt(db, { attemptId, userId });
    if (!attempt) throw notFound();
    const reason = problem(attempt, releaseId);
    if (reason) throw reason;
    return attempt;
  }

  const { view } = engine;

  /** Skips every question that is left, as with the Skip button, until the engine completes the survey. */
  function skipRest(token) {
    let session = service.getSession(token);
    while (session.question) {
      const { position, itemId } = session.question;
      ({ session } = service.submitAnswer(token, { position, itemId, status: 'skipped' }));
    }
    return session;
  }

  /**
   * What is saved for good when a survey ends. The engine's notes on the closing questions repeat those questions word for
   * word, and questions are never saved, so closingNotes writes the notes again whenever the result is read.
   */
  function endOf(token, { seed }, answers) {
    const { learning, experience, ...result } = service.getResult(token);
    return { result, stageInsights: engine.allInsights({ seed, answers }) };
  }

  /** Null when the student saw another question bank, whose words are not here any more. */
  async function closingNotes(attemptId) {
    const answers = await db.select({
      position: assessmentAnswer.position, itemId: assessmentAnswer.itemId, status: assessmentAnswer.status, category: assessmentAnswer.category, optionId: assessmentAnswer.optionId,
      bank: sql`${assessmentRelease.componentHashes} ->> 'questionBank'`,
    }).from(assessmentAnswer)
      .innerJoin(assessmentRelease, eq(assessmentRelease.id, assessmentAnswer.releaseId))
      .where(eq(assessmentAnswer.attemptId, attemptId))
      .orderBy(assessmentAnswer.position);
    const known = answers.every(({ bank }) => bank === engine.release.componentHashes.questionBank);
    return known ? engine.closingNotes(answers) : { learning: null, experience: null };
  }

  /** Repeats `once` while another request keeps getting there first. It returns undefined to be repeated. */
  async function untilSaved(once) {
    for (let i = 0; i < TRIES; i++) {
      const outcome = await once();
      if (outcome !== undefined) return outcome;
    }
    throw busy();
  }

  /** The student's attempt whatever its state, with its result and feedback if there are any. */
  async function savedAttempt(attemptId, userId) {
    const [row] = await db.select({
      attempt: assessmentAttempt, result: assessmentResult.result,
      feedback: { responseType: feedback.responseType, preferredCareerIds: feedback.preferredCareerIds, suggestedRoles: feedback.suggestedRoles, updatedAt: feedback.updatedAt },
    }).from(assessmentAttempt)
      .leftJoin(assessmentResult, eq(assessmentResult.attemptId, assessmentAttempt.id))
      .leftJoin(feedback, eq(feedback.attemptId, assessmentAttempt.id))
      .where(and(eq(assessmentAttempt.id, attemptId), eq(assessmentAttempt.userId, userId)));
    if (!row) throw notFound();
    return row;
  }

  /** The result of an attempt with what the pages show beside it. */
  async function savedResult(attemptId, userId) {
    const { attempt, result, feedback } = await savedAttempt(attemptId, userId);
    if (!result) throw problem(attempt, attempt.releaseId) ?? new ServiceError('RESULT_NOT_READY', 'Finish the survey first to see your summary.');
    // Saved in the same record, but shown on pages of their own (readInsight).
    const { stageInsights, ...shown } = result;
    // Results that were saved before the notes were left out still hold them.
    const notes = 'learning' in result ? {} : await closingNotes(attemptId);
    return { attemptId, number: attempt.attemptNumber, closedAt: attempt.closedAt.toISOString(), result: { ...shown, ...notes }, takesFeedback: attempt.status === 'completed', feedback };
  }

  /** The result, if the student can give feedback on it. A survey that was finished early has a result too, but takes none. */
  async function resultForFeedback(attemptId, userId) {
    const saved = await savedResult(attemptId, userId);
    if (!saved.takesFeedback) throw notCompleted();
    return saved;
  }

  return {
    /**
     * The engine's own view, and `registrationOpen`: whether a new survey can start now. `available` is the release
     * gate, which also applies to surveys in progress.
     */
    availability() {
      const view = service.availability();
      const closed = view.available && !canStart();
      return { ...view, registrationOpen: view.available && !closed, message: closed ? REGISTRATION_CLOSED : view.message };
    },

    /** The attempt that can be continued now, or null. */
    async activeAttempt({ userId }) {
      if (!service.availability().available) return null;
      const releaseId = await currentRelease();
      const attempt = await store.loadActiveAttempt(db, { userId });
      if (!attempt || problem(attempt, releaseId)) return null;
      return { attemptId: attempt.id, number: attempt.attemptNumber, startedAt: attempt.createdAt.toISOString(), session: view(attempt) };
    },

    /**
     * Starts an attempt, or returns the one in progress. One that can no longer continue is closed first. A new one needs
     * the student's consent to the current notice; one in progress goes on with the notice it began with. After a
     * finished survey there is a waiting time (cooldown.js).
     */
    async startAttempt({ userId, input }) {
      const releaseId = await currentRelease();
      const refusal = !canStart() ? new ServiceError('REGISTRATION_CLOSED', REGISTRATION_CLOSED) : (await hasConsent(db, userId)) ? undefined : consentRequired();
      if (refusal) {
        // Nothing is closed here, because the student could not start again.
        const active = await store.loadActiveAttempt(db, { userId });
        if (!active || problem(active, releaseId)) throw refusal;
        return { created: false, attemptId: active.id, session: view(active) };
      }
      const fresh = engine.newSession(input);
      return untilSaved(async () => {
        const { created, attempt, waitUntil } = await store.startAttempt(db, { userId, releaseId, attempt: fresh, termsVersion: TERMS_VERSION, now: new Date(now()) });
        if (waitUntil) throw coolingDown();
        if (created) return { created, attemptId: attempt.id, session: view({ ...attempt, answers: [] }) };
        if (attempt.releaseId !== releaseId) {
          await store.supersedeAttempt(db, { attemptId: attempt.id, userId, now: new Date(now()) });
          return undefined;
        }
        return { created, attemptId: attempt.id, session: view(await load(attempt.id, userId)) };
      });
    },

    /**
     * Until when the student has to wait for a new survey, or null, with the time that is left in words. `extra` says that
     * a Super Admin has allowed one survey before that. The start itself checks this again.
     */
    async nextStart({ userId }) {
      const time = new Date(now());
      const [{ waitUntil, exception }] = await readCooldowns(db, eq(userProfile.userId, userId), time);
      if (!waitUntil || exception) return { waitUntil: null, remaining: null, extra: Boolean(waitUntil) };
      return { waitUntil: waitUntil.toISOString(), remaining: remainingText(waitUntil, time), extra: false };
    },

    cooldownDays: () => readCooldownDays(db),

    async readAttempt({ userId, attemptId }) {
      return view(await load(attemptId, userId));
    },

    /** The current state, and a question that was answered earlier in this survey, with its answer (earlierQuestion in engine.js). */
    async readEarlier({ userId, attemptId, position }) {
      const attempt = await load(attemptId, userId);
      if (finished(attempt)) throw over();
      const earlier = engine.earlierQuestion(attempt, position);
      if (!earlier) throw behind();
      return { session: view(attempt), earlier };
    },

    /** The answers already given in an attempt, in words. For the student's own review only. */
    async readAnswers({ userId, attemptId }) {
      const attempt = await load(attemptId, userId);
      // A finished attempt may belong to an older release, whose words are not loaded here.
      if (attempt.releaseId !== (await currentRelease())) throw changed();
      return attempt.answers.map(engine.describeAnswer);
    },

    /** The answers of any student in words, for a Super Admin. answer-access.js checks and records this first. */
    async readAnswersAsAdmin({ adminUserId, attemptId }) {
      const releaseId = await currentRelease();
      const answers = await readAnswersAsAdmin(db, { adminUserId, attemptId });
      if (!answers) throw notFound();
      // The words of an older release are not loaded here.
      return answers.map((answer) => (answer.releaseId === releaseId ? engine.describeAnswer(answer) : { position: answer.position, text: null, status: answer.status, answer: null }));
    },

    /**
     * The stages of a survey, and with `stage` the insight of that one, or null while it has none. After the end it is the
     * saved copy, like the result. Before that, it is worked out from the answers so far.
     */
    async readInsight({ userId, attemptId, stage }) {
      const { attempt: { answerCount }, result } = await savedAttempt(attemptId, userId);
      const kept = result?.stageInsights;
      if (kept?.format === INSIGHTS_FORMAT) return { inProgress: false, answered: answerCount, stages: kept.stages, insight: kept.byStage[stage] ?? null };
      const attempt = await load(attemptId, userId);
      // Only a survey that ended before insights were saved gets here with an older release.
      if (attempt.releaseId !== (await currentRelease())) throw new ServiceError('INSIGHTS_GONE', 'The questions have changed since you took this survey, so its stage insights cannot be shown any more. Your results are kept.');
      return {
        inProgress: attempt.status === 'in_progress',
        answered: attempt.answers.length,
        stages: engine.stageList(attempt),
        insight: stage === undefined ? null : engine.readStage(attempt, stage),
      };
    },

    /** The engine's own reply, { duplicate, session }, and the stage that this answer completed, or null. */
    async submitAnswer({ userId, attemptId, request }) {
      return untilSaved(async () => {
        const attempt = await load(attemptId, userId);
        const { reply, answer, ending } = engine.withAttempt(attempt, (token, row) => {
          const accepted = service.submitAnswer(token, request);
          const { answers } = row();
          const completedStage = engine.completedStage({ seed: attempt.seed, answers }, request.position);
          const isLast = !accepted.duplicate && accepted.session.state === 'completed';
          return { reply: { ...accepted, completedStage }, answer: answers[request.position], ending: isLast ? endOf(token, attempt, answers) : undefined };
        });
        if (reply.duplicate) return reply;
        const saved = await store.saveAnswer(db, {
          attemptId, userId, releaseId: attempt.releaseId, version: attempt.updatedAt, position: request.position, answer, status: reply.session.state, ...ending, now: new Date(now()),
        });
        return saved ? reply : undefined;
      });
    },

    /**
     * Changes an answer that was given earlier in the stage in progress. This can change which questions follow, and then
     * later answers may no longer fit (changeAnswer in engine.js). Skipping a question also takes away its earlier answer.
     *
     * If answers would be lost, nothing is saved at first. The reply lists them in `removes`, and the student has to send the
     * change again with their number. `earlier` is the next question if that one has an answer too. Repeating a change that was
     * saved changes nothing.
     */
    async changeAnswer({ userId, attemptId, request: { removes: agreed, ...request } }) {
      const { position, itemId, status, value } = request;
      return untilSaved(async () => {
        const attempt = await load(attemptId, userId);
        if (finished(attempt)) throw over();
        const before = engine.earlierQuestion(attempt, position);
        if (before?.question.itemId !== itemId) throw behind();
        const reply = (current, session) => ({
          saved: true,
          session,
          completedStage: engine.completedStage(current, current.answers.length - 1),
          earlier: engine.earlierQuestion(current, position + 1),
        });
        if (before.answer.status === status && before.answer.value === value) return reply(attempt, view(attempt));
        if (!before.canChange) throw locked();
        const { session, answers, removed } = engine.changeAnswer(attempt, request);
        // The closing questions are always still to come, or their answers do not depend on each other.
        if (session.state !== 'in_progress') throw new Error('A changed answer cannot end a survey.');
        const lost = status === 'skipped' && before.answer.status === 'answered' ? [attempt.answers[position], ...removed] : removed;
        if (lost.length > 0 && lost.length !== agreed) {
          return { saved: false, removes: lost.map((answer) => ({ position: answer.position, text: engine.describeAnswer(answer).text })) };
        }
        const saved = await store.replaceAnswers(db, { attempt, answers, now: new Date(now()) });
        return saved ? reply({ ...attempt, answers }, session) : undefined;
      });
    },

    /**
     * "Finish now". Repeating it changes nothing.
     *
     * Before the closing questions it ends the attempt early. The closing questions come after the stages and count for no
     * direction, so there it skips the ones that are left, and the engine itself completes the survey.
     */
    async finishAttempt({ userId, attemptId }) {
      return untilSaved(async () => {
        const attempt = await load(attemptId, userId);
        if (finished(attempt)) return view(attempt);
        const { session, skipped, ending } = engine.withAttempt(attempt, (token, row) => {
          const isClosing = service.getSession(token).question?.stage > STAGES.length;
          const session = isClosing ? skipRest(token) : service.finishEarly(token);
          const { answers } = row();
          return { session, skipped: answers.slice(attempt.answers.length), ending: endOf(token, attempt, answers) };
        });
        const change = { attemptId, userId, releaseId: attempt.releaseId, version: attempt.updatedAt, ...ending, now: new Date(now()) };
        const saved = session.state === 'completed'
          ? await store.saveAnswers(db, { ...change, position: attempt.answers.length, answers: skipped, status: session.state })
          : await store.finishEarly(db, { ...change, answerCount: attempt.answers.length });
        return saved ? session : undefined;
      });
    },

    /** The saved copy, never a new calculation, so it stays the same when the questions change. */
    readResult: ({ userId, attemptId }) => savedResult(attemptId, userId),

    /** The same for the feedback page. It refuses what saveFeedback refuses: every survey that is not completed. */
    readForFeedback: ({ userId, attemptId }) => resultForFeedback(attemptId, userId),

    /** Every attempt, newest first. */
    async listAttempts({ userId }) {
      const releaseId = service.availability().available ? await currentRelease() : undefined;
      const count = (status) => sql`(select count(*)::int from assessment_answer a where a.attempt_id = ${assessmentAttempt.id} and a.status = ${status})`;
      const rows = await db.select({
        attempt: assessmentAttempt,
        skipped: count('skipped'),
        notTriedYet: count('not_tried_yet'),
        suggestsDirections: assessmentResult.suggestsDirections,
        leadingIds: assessmentResult.leadingCareerIds,
        names: sql`(select jsonb_object_agg(c ->> 'id', c ->> 'name') from jsonb_array_elements(${assessmentResult.result} -> 'groups') g, jsonb_array_elements(g -> 'careers') c)`,
        headline: sql`${assessmentResult.result} #>> '{headline,title}'`,
        mode: sql`${assessmentResult.result} ->> 'mode'`,
        feedbackType: feedback.responseType,
      }).from(assessmentAttempt)
        .leftJoin(assessmentResult, eq(assessmentResult.attemptId, assessmentAttempt.id))
        .leftJoin(feedback, eq(feedback.attemptId, assessmentAttempt.id))
        .where(eq(assessmentAttempt.userId, userId))
        .orderBy(desc(assessmentAttempt.attemptNumber));
      return rows.map(({ attempt, skipped, notTriedYet, suggestsDirections, leadingIds, names, headline, mode, feedbackType }) => {
        const reason = releaseId === undefined ? undefined : problem(attempt, releaseId);
        return {
          attemptId: attempt.id,
          number: attempt.attemptNumber,
          // An attempt that can no longer continue says so before startAttempt closes it.
          status: finished(attempt) || !reason ? attempt.status : reason.code === 'SESSION_EXPIRED' ? 'expired' : 'superseded',
          startedAt: attempt.createdAt.toISOString(),
          closedAt: attempt.closedAt?.toISOString() ?? null,
          questionsSeen: attempt.answerCount,
          skipped,
          notTriedYet,
          result: suggestsDirections === null ? null : { suggestsDirections, headline, leadingCareers: leadingIds.map((id) => ({ id, name: names[id] })), isTest: isTestResult({ mode }) },
          feedbackType,
        };
      });
    },

    /**
     * Saves feedback on the result of a completed survey. Sending it again replaces it. It lies in a table of its own that
     * neither the engine nor the stage insights read, and the result itself never changes.
     */
    async saveFeedback({ userId, attemptId, input }) {
      const { result } = await resultForFeedback(attemptId, userId);
      const invalid = (message) => new ServiceError('INVALID_REQUEST', message);
      const { responseType, preferredCareerIds, suggestedRoles } = input;
      const isEmpty = preferredCareerIds.length + suggestedRoles.length === 0;
      const known = new Set(result.groups.flatMap((group) => group.careers.map((career) => career.id)));
      if (!preferredCareerIds.every((id) => known.has(id))) throw invalid('Please choose from the directions shown.');
      // Only a result that puts directions forward can be confirmed or corrected.
      if ((responseType === 'general_preference') !== (leadingCareers(result).length === 0)) throw invalid('This feedback does not fit your summary.');
      if (responseType === 'aligned' && !isEmpty) throw invalid('Please choose either "these feel right" or other directions.');
      if (responseType !== 'aligned' && isEmpty) throw invalid('Please choose at least one direction or suggest a career role.');
      const values = { responseType, preferredCareerIds, suggestedRoles, updatedAt: new Date(now()) };
      const [saved] = await db.insert(feedback).values({ attemptId, createdAt: values.updatedAt, ...values })
        .onConflictDoUpdate({ target: feedback.attemptId, set: values })
        .returning({ responseType: feedback.responseType, preferredCareerIds: feedback.preferredCareerIds, suggestedRoles: feedback.suggestedRoles, updatedAt: feedback.updatedAt });
      return saved;
    },
  };
}

let assessment;
/** The application's shared instance: the bank is prepared once per process. */
export function getAssessment() {
  assessment ??= createAssessment({ db: getDb(), mode: assessmentMode(), canStart: registrationOpen });
  return assessment;
}
