/**
 * The V2 engine, unchanged, set up for this application. SERVER ONLY: the bank holds scoring links.
 *
 * ASSESSMENT_MODE decides which questions exist. "demonstration" (development) and "beta" (the live site) show the DRAFT
 * questions, and every result says so. Anything else means student mode, where the engine's own release gate refuses every
 * session until the questions, the consent text and the approvals exist. The beta is a decision of the Founder and no
 * approval: see "The beta" in docs/maintainer-guide.md.
 */
import { randomBytes } from 'node:crypto';
import { createAdaptiveEngine } from '../../v2/adaptive/engine.ts';
import { buildItemModel } from '../../v2/adaptive/items.ts';
import { devDraftPolicy, studentPolicy } from '../../v2/adaptive/policy.ts';
import { validateQuestionBank } from '../../v2/config/questionBankValidator.ts';
import { createCareerConfig } from '../../v2/content/careerConfig.ts';
import { buildDataManifest } from '../../v2/release/dataManifest.ts';
import { AssessmentService, hashToken } from '../../v2/server/assessmentService.ts';
import { MemorySessionStore } from '../../v2/server/sessionStore.ts';
import finalBank from './bank/v2-final-2026-12-24.json' with { type: 'json' };
import { compatibilityKey } from './compatibility.js';
import * as insight from './insight.js';
import { RESUME_MS } from './store.js';

/** Raise this when engine CODE changes. The engine's fingerprint covers only its data. "dev" marks the draft bank. */
export const ENGINE_VERSION = 'v2-dev-1';

/**
 * The final wording from the question bank handover, copied unchanged. Its questions are still drafts. The original
 * bank stays in src/v2/content. New wording gets a new file and a new version here, never a change to this file.
 */
export const FINAL_BANK = { version: 'v2-final-2026-12-24', questions: finalBank };

export const assessmentMode = () => (['demonstration', 'beta'].includes(process.env.ASSESSMENT_MODE) ? process.env.ASSESSMENT_MODE : 'student');

/**
 * May students start NEW surveys? This is separate from the release gate, and it can only close: with it open, the
 * engine still decides. A survey in progress goes on either way. Any unknown word means closed.
 */
export const registrationOpen = () => ['', 'open'].includes(process.env.ASSESSMENT_REGISTRATION ?? '');

/** Saved answers in the form the engine takes. */
const engineAnswers = (answers) => answers.map(({ itemId, status, category, optionId }) => ({
  itemId, status, ...(category == null ? {} : { category }), ...(optionId == null ? {} : { optionId }),
}));
/** A saved answer in the words of a request: the value is the number of a rating or the ID of an option. */
const givenAnswer = ({ status, category, optionId }) => ({ status, ...(status === 'answered' && { value: optionId ?? String(category) }) });

/** `bank` is another bank only in tests and comparisons. */
export function createEngine(mode, now = Date.now, bank = FINAL_BANK) {
  const built = buildItemModel(createCareerConfig(), bank.questions);
  if (!built.ok) throw new Error(built.message);
  const { model } = built;
  const validated = validateQuestionBank(bank.questions, model.config);
  if (!validated.ok) throw new Error('The question bank is not valid.');
  const questionBank = validated.bank;
  const { policy, policyHash } = createAdaptiveEngine(model, ['demonstration', 'beta'].includes(mode) ? devDraftPolicy() : studentPolicy(), 'setup');
  const sessions = new MemorySessionStore();
  const service = new AssessmentService({ model, bank: questionBank, policy, store: sessions, now, limits: { idleMs: RESUME_MS, maxSessions: 1000 } });
  const { components, fingerprint } = buildDataManifest({ bank: questionBank, configuration: model.config, policy });
  // The engine and the saved release must name the same data.
  if (fingerprint !== service.fingerprint) throw new Error('The release fingerprint differs from the engine.');

  /** Puts a saved attempt into the engine for the length of one call. Its access token never leaves this function. */
  function withAttempt(attempt, use) {
    const token = randomBytes(32).toString('base64url');
    const active = attempt.status === 'in_progress';
    sessions.create({
      sessionId: attempt.id,
      tokenHash: hashToken(token),
      mode: service.mode,
      state: attempt.status,
      seed: attempt.seed,
      policyHash,
      releaseFingerprint: fingerprint,
      consentVersion: attempt.consentVersion,
      createdAt: attempt.createdAt.getTime(),
      updatedAt: attempt.updatedAt.getTime(),
      // Our 30 days are for unfinished attempts. A finished one is kept.
      expiresAt: active ? attempt.expiresAt.getTime() : now() + RESUME_MS,
      answers: engineAnswers(attempt.answers),
    });
    try {
      return use(token, () => sessions.findByTokenHash(hashToken(token)));
    } finally {
      sessions.delete(attempt.id);
    }
  }

  const view = (attempt) => withAttempt(attempt, (token) => service.getSession(token));

  /**
   * A question that the student has already seen, as it was shown then, and the answer to it. Null if there is none at this
   * position. `canChange` says whether its stage is still in progress. The insight of a completed stage rests on its answers,
   * and the student has seen it, so they stay as they are.
   */
  function earlierQuestion(attempt, position) {
    const saved = attempt.answers[position];
    if (!saved) return null;
    const { question } = view({ ...attempt, answers: attempt.answers.slice(0, position) });
    return { question, answer: givenAnswer(saved), canChange: question.stage === view(attempt).question.stage };
  }

  /**
   * The survey with another answer to an earlier question. The engine plays it again from there. As long as it stays in the
   * same stage and asks a question that the student has already answered, that answer is given again. Then `removed` holds
   * the answers whose question was not asked any more. Kept answers are the objects from `attempt.answers`.
   */
  function changeAnswer(attempt, request) {
    const answers = attempt.answers.slice(0, request.position);
    const later = new Map(attempt.answers.slice(request.position + 1).map((answer) => [answer.itemId, answer]));
    return withAttempt({ ...attempt, answers }, (token, row) => {
      const { stage } = service.getSession(token).question;
      let { session } = service.submitAnswer(token, request);
      answers.push(row().answers[request.position]);
      while (session.question?.stage === stage && later.has(session.question.itemId)) {
        const { position, itemId } = session.question;
        const kept = later.get(itemId);
        later.delete(itemId);
        answers.push(kept);
        ({ session } = service.submitAnswer(token, { position, itemId, ...givenAnswer(kept) }));
      }
      return { session, answers, removed: [...later.values()] };
    });
  }

  const setup = { model, policy, mode: service.mode };
  const saved = ({ seed, answers }) => ({ seed, answers: engineAnswers(answers) });

  /** A saved answer as the student saw it: the question and the words of the chosen option. */
  function describeAnswer({ position, itemId, status, category, optionId }) {
    const item = model.byId.get(itemId);
    const index = category === null ? item.optionIds.indexOf(optionId) : category - 1;
    return { position, text: item.text, status, answer: status === 'answered' ? item.labels[index] : null };
  }

  return {
    service,
    withAttempt,
    view,
    earlierQuestion,
    changeAnswer,
    /** Which stages of a saved attempt are completed, and the insight of one of them (see insight.js). */
    stageList: (attempt) => insight.stageList(setup, saved(attempt)),
    readStage: (attempt, stage) => insight.readStage(setup, saved(attempt), stage),
    /** The stage that an answer completed, or null. */
    completedStage: (attempt, position) => insight.completedStage(setup, saved(attempt), position),
    /** All insights of a survey that has just ended, to be saved with its result. `answers` are in the engine's form. */
    allInsights: (session) => insight.allInsights(setup, session),
    /** The engine's new session: its ID, seed and consent version. */
    newSession(input) {
      const { token } = service.createSession(input);
      const { sessionId, seed, consentVersion } = sessions.findByTokenHash(hashToken(token));
      sessions.delete(sessionId);
      return { id: sessionId, seed, consentVersion };
    },
    describeAnswer,
    /** The notes on the closing questions, exactly as the engine writes them into its result, from saved answers. */
    closingNotes(answers) {
      const notesOn = (items) => answers.filter(({ itemId }) => items.includes(model.byId.get(itemId)))
        .map((answer) => ({ text: describeAnswer(answer).text, answer: describeAnswer(answer).answer ?? 'skipped' }));
      return { learning: notesOn(model.learningItems), experience: notesOn(model.experienceItems) };
    },
    release: {
      fingerprint,
      engineVersion: ENGINE_VERSION,
      compatibilityKey: compatibilityKey({ bank: questionBank, componentHashes: components, engineVersion: ENGINE_VERSION }),
      // The bank itself stays in this folder. The database keeps its name and its hashes.
      bankVersion: bank.version,
      mode: service.mode,
      policyHash,
      componentHashes: components,
    },
  };
}
