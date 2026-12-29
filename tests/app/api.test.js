/** The real API routes with the real engine, login and migrations, on an in-memory PostgreSQL. */
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as assessmentRoute from '../../src/app/api/assessment/route.js';
import * as attemptsRoute from '../../src/app/api/attempts/route.js';
import * as attemptRoute from '../../src/app/api/attempts/[attemptId]/route.js';
import * as answersRoute from '../../src/app/api/attempts/[attemptId]/answers/route.js';
import * as feedbackRoute from '../../src/app/api/attempts/[attemptId]/feedback/route.js';
import * as finishRoute from '../../src/app/api/attempts/[attemptId]/finish/route.js';
import * as resultRoute from '../../src/app/api/attempts/[attemptId]/result/route.js';
import { createAssessment } from '../../src/server/assessment/assessment.js';
import { createEngine, FINAL_BANK } from '../../src/server/assessment/engine.js';
import { parseAnswer, parseStart } from '../../src/server/assessment/requests.js';
import { latestCompleted } from '../../src/lib/result.js';
import { assessmentAnswer, assessmentAttempt, assessmentRelease, assessmentResult, feedback } from '../../src/server/db/schema/index.js';
import * as engineHttp from '../../src/v2/server/httpApp.ts';
import { ORIGIN, startNeonAuth } from './fake-neon-auth.js';
import { expireAttempts, finishEarly, saveAnswer, supersedeAttempt } from '../../src/server/assessment/store.js';
import { addRelease, addUser, createDatabase, DAY, RESULT } from './helpers.js';

let neon;
let client;
let db;

beforeAll(async () => {
  process.env.ASSESSMENT_MODE = 'demonstration';
  ({ client, db } = await createDatabase());
  neon = startNeonAuth(client);
  globalThis.__devtrackDb = { db };
});
afterAll(async () => {
  delete globalThis.__devtrackDb;
  await client.close();
});

async function call(handler, { cookie, attemptId, body, headers } = {}) {
  const request = new Request(`${ORIGIN}/api/x`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { ...(cookie && { cookie }), ...(body !== undefined && { 'content-type': 'application/json', origin: ORIGIN }), ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
  const response = await handler(request, { params: Promise.resolve(attemptId === undefined ? {} : { attemptId }) });
  return { status: response.status, body: await response.json(), headers: response.headers };
}

async function student() {
  const id = await addUser(db);
  const cookie = await neon.cookieFor(id);
  const at = (attemptId) => ({ cookie, attemptId });
  return {
    cookie,
    id,
    overview: () => call(assessmentRoute.GET, { cookie }),
    start: (body = { acknowledged: true }) => call(assessmentRoute.POST, { cookie, body }),
    list: async () => (await call(attemptsRoute.GET, { cookie })).body.attempts,
    read: (id) => call(attemptRoute.GET, at(id)),
    answers: (id) => call(answersRoute.GET, at(id)),
    answer: (id, body) => call(answersRoute.POST, { ...at(id), body }),
    finish: (id) => call(finishRoute.POST, { ...at(id), body: {} }),
    result: (id) => call(resultRoute.GET, at(id)),
    feedback: (id, body) => call(feedbackRoute.PUT, { ...at(id), body: { preferredCareerIds: [], suggestedRoles: [], ...body } }),
  };
}

const reply = (question, pick = 0) => ({ position: question.position, itemId: question.itemId, status: 'answered', value: question.options.at(pick).value });
/** Someone who enjoys a few kinds of work and not the others, so that the engine finds directions. */
const LIKES = /_(ui_frontend|visual_interaction_design|mobile_apps)_/;
const choose = (question) => reply(question, LIKES.test(question.itemId) ? -1 : 0);

async function begin(who) {
  const { status, body } = await who.start();
  expect(status).toBe(201);
  return body;
}
async function answerAll(who, attemptId, session, pick) {
  while (session.question) {
    const { status, body } = await who.answer(attemptId, pick(session.question));
    expect(status).toBe(200);
    session = body.session;
  }
  return session;
}
const storedAnswers = (attemptId) => db.select().from(assessmentAnswer).where(eq(assessmentAnswer.attemptId, attemptId)).orderBy(assessmentAnswer.position);
const storedAttempt = async (attemptId) => (await db.select().from(assessmentAttempt).where(eq(assessmentAttempt.id, attemptId)))[0];
const change = (attemptId, values) => db.update(assessmentAttempt).set(values).where(eq(assessmentAttempt.id, attemptId));
/** Makes it look as if this survey had ended so long ago, because the next one has to wait 30 days (cooldown.test.js). */
const endedDaysAgo = (attemptId, days) => change(attemptId, { closedAt: new Date(Date.now() - days * DAY) });

describe('a complete survey', () => {
  it('start, answer, resume, complete, result, feedback, history', async () => {
    const who = await student();
    expect((await who.overview()).body).toMatchObject({ available: true, mode: 'demonstration', maxQuestions: 50, activeAttempt: null });
    const { attemptId, session } = await begin(who);
    expect(session).toMatchObject({ state: 'in_progress', answered: 0, question: { position: 0, draft: true } });

    let current = (await who.answer(attemptId, reply(session.question, -1))).body.session;
    current = (await who.answer(attemptId, { position: 1, itemId: current.question.itemId, status: 'skipped' })).body.session;
    current = (await who.answer(attemptId, { position: 2, itemId: current.question.itemId, status: 'not_tried_yet' })).body.session;
    // Another request, as after a refresh or a new login: the same place and the same next question.
    expect((await who.read(attemptId)).body).toEqual({ ...current, expiresAt: expect.any(String) });
    expect((await who.overview()).body.activeAttempt).toMatchObject({ attemptId, number: 1, session: { answered: 3 } });
    expect((await who.answers(attemptId)).body.answers).toEqual([
      { position: 0, text: session.question.text, status: 'answered', answer: session.question.options.at(-1).label },
      { position: 1, text: expect.any(String), status: 'skipped', answer: null },
      { position: 2, text: expect.any(String), status: 'not_tried_yet', answer: null },
    ]);
    expect((await who.result(attemptId)).body.error.code).toBe('RESULT_NOT_READY');

    const last = await answerAll(who, attemptId, current, choose);
    expect(last).toMatchObject({ state: 'completed', question: null });
    const stored = await storedAnswers(attemptId);
    expect(stored.map((answer) => answer.position)).toEqual(stored.map((_, i) => i));
    expect(stored).toHaveLength(last.answered);

    const { body: result } = await who.result(attemptId);
    expect(result).toMatchObject({ mode: 'demonstration', ended: 'completed', questionsSeen: last.answered });
    expect(result.groups.flatMap((group) => group.careers)).toHaveLength(16);
    expect((await who.result(attemptId)).body).toEqual(result);
    const leading = result.groups.filter((group) => group.id.startsWith('leading_')).flatMap((group) => group.careers);
    expect(leading.length).toBeGreaterThan(0);

    expect((await who.feedback(attemptId, { responseType: 'aligned' })).status).toBe(200);
    expect((await who.feedback(attemptId, { responseType: 'partial', preferredCareerIds: ['data-engineer'], suggestedRoles: [' Data  Analyst '] })).body).toMatchObject({ responseType: 'partial', preferredCareerIds: ['data-engineer'], suggestedRoles: ['Data Analyst'] });
    expect(await db.select().from(feedback).where(eq(feedback.attemptId, attemptId))).toHaveLength(1);

    expect(await who.list()).toEqual([expect.objectContaining({
      attemptId, number: 1, status: 'completed', questionsSeen: last.answered, feedbackType: 'partial',
      result: { suggestsDirections: true, headline: result.headline?.title ?? null, leadingCareers: leading.map(({ id, name }) => ({ id, name })), isTest: true },
    })]);
    await endedDaysAgo(attemptId, 30);
    expect((await begin(who)).attemptId).not.toBe(attemptId);
    expect((await who.list()).map((attempt) => attempt.number)).toEqual([2, 1]);
  });

  it('gives the same questions and result as the engine alone', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    await answerAll(who, attemptId, session, choose);
    const { seed } = await storedAttempt(attemptId);
    const { createAdaptiveEngine, replaySession } = await import('../../src/v2/adaptive/engine.ts');
    const { buildAdaptiveReport } = await import('../../src/v2/adaptive/report.ts');
    const { buildResultView } = await import('../../src/v2/server/resultView.ts');
    const { buildItemModel } = await import('../../src/v2/adaptive/items.ts');
    const { devDraftPolicy } = await import('../../src/v2/adaptive/policy.ts');
    const { createCareerConfig } = await import('../../src/v2/content/careerConfig.ts');
    const engine = createAdaptiveEngine(buildItemModel(createCareerConfig(), FINAL_BANK.questions).model, devDraftPolicy(), seed);
    const answers = (await storedAnswers(attemptId)).map(({ itemId, status, category, optionId }) => ({ itemId, status, ...(category !== null && { category }), ...(optionId !== null && { optionId }) }));
    const alone = buildResultView(buildAdaptiveReport(engine, replaySession(engine, answers), 'completed'), 'demonstration');
    expect((await who.result(attemptId)).body).toEqual(JSON.parse(JSON.stringify(alone)));
  });
});

describe('the latest completed result', () => {
  it('is never hidden by a survey in progress or stopped early, and all of them stay in the history', async () => {
    const who = await student();
    const latest = async () => latestCompleted(await who.list());
    expect(await latest()).toBeNull();
    const first = await begin(who);
    expect(await latest()).toBeNull();
    await answerAll(who, first.attemptId, first.session, choose);
    await endedDaysAgo(first.attemptId, 60);
    const before = await who.list();
    expect(await latest()).toMatchObject({ attemptId: first.attemptId, number: 1, status: 'completed' });

    // Just started, then with some answers, then stopped.
    const second = await begin(who);
    expect(await latest()).toEqual(before[0]);
    await who.answer(second.attemptId, reply(second.session.question));
    expect(await latest()).toEqual(before[0]);
    expect((await who.overview()).body.activeAttempt).toMatchObject({ attemptId: second.attemptId, session: { answered: 1 } });
    await who.finish(second.attemptId);
    expect(await latest()).toEqual(before[0]);
    await endedDaysAgo(second.attemptId, 30);
    const third = await begin(who);
    await change(third.attemptId, { expiresAt: new Date(Date.now() - 1000) });
    expect(await latest()).toEqual(before[0]);

    const fourth = await begin(who);
    expect((await who.list()).map(({ number, status }) => [number, status])).toEqual([[4, 'in_progress'], [3, 'expired'], [2, 'stopped_early'], [1, 'completed']]);
    await answerAll(who, fourth.attemptId, fourth.session, choose);
    expect(await latest()).toMatchObject({ attemptId: fourth.attemptId, number: 4 });
    expect((await who.result(first.attemptId)).status).toBe(200);
  });
});

describe('how a survey ends', () => {
  it('the engine may end it before question 50, and then it is completed like any other', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    // Low interest everywhere: there is nothing to follow up, so the engine needs fewer questions.
    const last = await answerAll(who, attemptId, session, (question) => reply(question, 0));
    expect(last).toMatchObject({ state: 'completed', question: null });
    expect(last.answered).toBeLessThan(50);
    expect(await storedAttempt(attemptId)).toMatchObject({ status: 'completed', answerCount: last.answered, closedAt: expect.any(Date) });
    expect((await who.result(attemptId)).body).toMatchObject({ ended: 'completed', questionsSeen: last.answered });
    expect(latestCompleted(await who.list())).toMatchObject({ attemptId, status: 'completed', questionsSeen: last.answered });
  });

  it('left alone, expired, closed by new questions, or ended by the student: never completed', async () => {
    const outcome = async (end) => {
      const who = await student();
      let { attemptId, session } = await begin(who);
      for (let i = 0; i < 12; i++) ({ session } = (await who.answer(attemptId, choose(session.question))).body);
      await end(who, attemptId);
      const attempts = await who.list();
      expect(latestCompleted(attempts)).toBeNull();
      const { status, body } = await who.result(attemptId);
      return [attempts.at(-1).status, (await storedAttempt(attemptId)).status, status === 200 ? body.ended : body.error.code];
    };
    expect(await outcome(async () => {})).toEqual(['in_progress', 'in_progress', 'RESULT_NOT_READY']);
    expect(await outcome((who, id) => change(id, { expiresAt: new Date(Date.now() - 1000) }))).toEqual(['expired', 'in_progress', 'SESSION_EXPIRED']);
    expect(await outcome(async (who, id) => { await change(id, { expiresAt: new Date(Date.now() - 1000) }); await begin(who); })).toEqual(['expired', 'expired', 'SESSION_EXPIRED']);
    expect(await outcome(async (who, id) => { await change(id, { releaseId: await addRelease(db) }); await begin(who); })).toEqual(['superseded', 'superseded', 'VERSION_CHANGED']);
    // "Finish now": the engine sums up what there is and says that the survey was stopped. Only the student sees it.
    expect(await outcome((who, id) => who.finish(id))).toEqual(['stopped_early', 'stopped_early', 'stopped_early']);
  });
});

describe('stage insights', () => {
  const service = () => createAssessment({ db, mode: 'demonstration' });

  it('open after each stage, again after a refresh or a new login, and the survey goes on', async () => {
    const who = await student();
    let { attemptId, session } = await begin(who);
    const read = (stage) => service().readInsight({ userId: who.id, attemptId, stage });
    expect(await read(1)).toMatchObject({ inProgress: true, answered: 0, insight: null });
    const seen = [];
    while (session.question) {
      const { question, answered } = session;
      const { body } = await who.answer(attemptId, choose(question));
      session = body.session;
      if (body.completedStage === null) {
        // Not after the last answer, not in the middle of a stage, and not after a closing question.
        if (session.question && question.stage <= 5) expect(session.question.stage).toBe(question.stage);
        continue;
      }
      expect(body.completedStage).toBe(question.stage);
      const first = await read(body.completedStage);
      expect(first).toMatchObject({ inProgress: true, answered: answered + 1, insight: { stage: question.stage, answered: answered + 1 } });
      expect(first.insight.next.stage).toBe(session.question.stage > 5 ? null : session.question.stage);
      // The reply got lost, and the page sends the answer again.
      expect((await who.answer(attemptId, choose(question))).body).toEqual({ duplicate: true, session: { ...session, expiresAt: expect.any(String) }, completedStage: question.stage });
      expect(await read(question.stage)).toEqual(first);
      // Reading changes nothing: the next question waits.
      expect((await who.read(attemptId)).body.question).toEqual(session.question);
      seen.push(first);
    }
    const stages = seen.map(({ insight }) => insight.stage);
    expect(stages.slice(0, 3)).toEqual([1, 2, 3]);
    expect(stages.at(-1)).toBe(5);
    expect((await who.result(attemptId)).status).toBe(200);
    // The same insights open after the survey has ended.
    for (const { insight } of seen) expect(await read(insight.stage)).toMatchObject({ inProgress: false, insight });
  });

  it('after an early end only the completed stages have one', async () => {
    const who = await student();
    let { attemptId, session } = await begin(who);
    for (let i = 0; i < 12; i++) ({ session } = (await who.answer(attemptId, choose(session.question))).body);
    await who.finish(attemptId);
    const { inProgress, stages } = await service().readInsight({ userId: who.id, attemptId });
    expect([inProgress, stages.map(({ status }) => status)]).toEqual([false, ['completed', 'open', 'open', 'open', 'open']]);
    expect((await service().readInsight({ userId: who.id, attemptId, stage: 1 })).insight.answered).toBe(10);
    expect((await service().readInsight({ userId: who.id, attemptId, stage: 2 })).insight).toBeNull();
    // Saved with the summary, so new questions change nothing here either.
    await change(attemptId, { releaseId: await addRelease(db) });
    expect((await service().readInsight({ userId: who.id, attemptId, stage: 1 })).insight.answered).toBe(10);
  });

  it('nobody else can open them, and during a survey none opens with other questions or in student mode', async () => {
    const [who, other] = [await student(), await student()];
    const { attemptId, session } = await begin(who);
    for (let i = 0, next = session; i < 10; i++) ({ session: next } = (await who.answer(attemptId, choose(next.question))).body);
    const read = (userId = who.id) => service().readInsight({ userId, attemptId, stage: 1 });
    expect((await read()).insight.stage).toBe(1);
    await expect(read(other.id)).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });
    await expect(createAssessment({ db, mode: 'student' }).readInsight({ userId: who.id, attemptId, stage: 1 })).rejects.toMatchObject({ code: 'RELEASE_BLOCKED' });
    const { releaseId } = await storedAttempt(attemptId);
    await change(attemptId, { releaseId: await addRelease(db) });
    await expect(read()).rejects.toMatchObject({ code: 'VERSION_CHANGED' });
    await change(attemptId, { releaseId });
    await who.finish(attemptId);
    expect((await read()).insight.stage).toBe(1);
    await expect(read(other.id)).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });
  });

  it('are saved with the result: after new questions, new engine code or a closed gate they stay exactly the same', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    const live = {};
    for (let next = session; next.question;) {
      const { body } = await who.answer(attemptId, choose(next.question));
      next = body.session;
      if (body.completedStage) live[body.completedStage] = (await service().readInsight({ userId: who.id, attemptId, stage: body.completedStage })).insight;
    }
    const everyStage = (assessment) => Promise.all([1, 2, 3, 4, 5].map((stage) => assessment.readInsight({ userId: who.id, attemptId, stage })));
    const before = await everyStage(service());
    const { body: shown } = await who.result(attemptId);
    // The student sees later what they saw during the survey.
    expect(before.map(({ insight }) => insight)).toEqual([1, 2, 3, 4, 5].map((stage) => live[stage] ?? null));

    await change(attemptId, { releaseId: await addRelease(db, { engineVersion: 'v0-long-gone', bankVersion: 'long-gone' }) });
    expect(await everyStage(service())).toEqual(before);
    expect(await everyStage(createAssessment({ db, mode: 'student' }))).toEqual(before);

    // They lie beside the result and are not mixed into it.
    const [{ result: { stageInsights, ...result } }] = await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId));
    expect(stageInsights.format).toBe(1);
    expect(shown).toMatchObject(result);
    expect(shown.stageInsights).toBeUndefined();
    expect((await who.result(attemptId)).body).toEqual(shown);
  });

  it('of a survey that ended before they were saved: open while its questions are in use, and the result stays in any case', async () => {
    const who = await student();
    let { attemptId, session } = await begin(who);
    for (let i = 0; i < 10; i++) ({ session } = (await who.answer(attemptId, choose(session.question))).body);
    const { releaseId } = await storedAttempt(attemptId);
    // Such a result also still holds the engine's notes on the closing questions.
    const old = { ...RESULT, learning: [{ text: 'An old question', answer: 'Agree' }], experience: [] };
    expect(await finishEarly(db, { attemptId, userId: who.id, releaseId, answerCount: 10, result: old })).toBe(true);
    const read = () => service().readInsight({ userId: who.id, attemptId, stage: 1 });
    expect((await read()).insight.answered).toBe(10);
    await change(attemptId, { releaseId: await addRelease(db) });
    await expect(read()).rejects.toMatchObject({ code: 'INSIGHTS_GONE' });
    expect((await who.result(attemptId)).body).toEqual(old);
  });
});

describe('questions are never saved', () => {
  /** Every text of 25 characters or more in the question bank, and every question ID. */
  const texts = [];
  const collect = (value) => {
    if (typeof value === 'string') { if (value.length >= 25) texts.push(value); } else if (value && typeof value === 'object') Object.values(value).forEach(collect);
  };
  const { questions } = FINAL_BANK.questions;
  collect(questions);
  const found = (record) => [...texts, ...questions.map(({ id }) => id)].filter((text) => JSON.stringify(record).includes(JSON.stringify(text).slice(1, -1)));

  it.each([
    ['completed', () => false],
    ['completed without its closing questions', ({ stage }) => stage > 5],
    ['stopped early', ({ position }) => position === 20],
  ])('%s: not in the result or the insights, and the student still reads the engine\'s whole result', async (_, stop) => {
    const who = await student();
    let { attemptId, session } = await begin(who);
    while (session.question && !stop(session.question)) ({ session } = (await who.answer(attemptId, choose(session.question))).body);
    if (session.question) await who.finish(attemptId);
    const [{ result: record }] = await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId));
    expect(found(record)).toEqual([]);

    const engine = createEngine('demonstration');
    const own = engine.withAttempt({ ...(await storedAttempt(attemptId)), answers: await storedAnswers(attemptId) }, (token) => engine.service.getResult(token));
    if (stop({ stage: 1, position: 20 }) === false) expect(found(own)).toHaveLength(3);
    expect((await who.result(attemptId)).body).toEqual(JSON.parse(JSON.stringify(own)));
  });

  it('new engine code with the same question bank keeps the notes on the closing questions, a new bank leaves them out', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    await answerAll(who, attemptId, session, choose);
    const { body: before } = await who.result(attemptId);
    expect([before.learning.length, before.experience.length]).toEqual([2, 1]);
    const { componentHashes } = createEngine('demonstration').release;
    const moveTo = async (hashes) => {
      const releaseId = await addRelease(db, { componentHashes: hashes });
      await change(attemptId, { releaseId });
      await db.execute(sql`alter table assessment_answer disable trigger user`);
      await db.update(assessmentAnswer).set({ releaseId }).where(eq(assessmentAnswer.attemptId, attemptId));
      await db.execute(sql`alter table assessment_answer enable trigger user`);
    };
    await moveTo({ ...componentHashes, policy: 'new' });
    expect((await who.result(attemptId)).body).toEqual(before);
    await moveTo({ ...componentHashes, questionBank: 'new' });
    expect((await who.result(attemptId)).body).toEqual({ ...before, learning: null, experience: null });
  });
});

describe('feedback', () => {
  const service = () => createAssessment({ db, mode: 'demonstration' });
  const ownerOf = async (who, attemptId) => ({ attemptId, userId: who.id, releaseId: (await storedAttempt(attemptId)).releaseId });
  /** A completed survey with a result that puts a direction forward. Only `answered` really answers all of its questions. */
  async function finished({ answered = false, result = RESULT } = {}) {
    const who = await student();
    const { attemptId, session } = await begin(who);
    if (answered) await answerAll(who, attemptId, session, choose);
    else expect(await saveAnswer(db, { ...await ownerOf(who, attemptId), position: 0, answer: { itemId: session.question.itemId, status: 'skipped' }, status: 'completed', result })).toBe(true);
    const give = async (body) => { const { status, body: reply } = await who.feedback(attemptId, body); return [status, reply.suggestedRoles ?? reply.error.code]; };
    const kept = async () => (await service().readResult({ userId: who.id, attemptId })).feedback;
    return { who, attemptId, give, kept };
  }
  const refused = [400, 'INVALID_REQUEST'];

  // How a survey gets into each status but "completed", and why it takes no feedback then.
  it.each([
    ['in progress', async () => {}, 409, 'RESULT_NOT_READY'],
    ['not used for too long', async ({ attemptId }) => change(attemptId, { expiresAt: new Date(Date.now() - 1000) }), 410, 'SESSION_EXPIRED'],
    ['expired', async ({ attemptId, userId }) => { await change(attemptId, { expiresAt: new Date(Date.now() - 1000) }); expect(await expireAttempts(db, { userId })).toBe(1); }, 410, 'SESSION_EXPIRED', 'expired'],
    ['closed', async (owner) => expect(await supersedeAttempt(db, owner)).toBe(true), 409, 'VERSION_CHANGED', 'superseded'],
    ['finished early, with a direction', async (owner) => expect(await finishEarly(db, { ...owner, answerCount: 0, result: RESULT })).toBe(true), 409, 'SURVEY_NOT_COMPLETED', 'stopped_early'],
    ['finished early, without a direction', async (owner) => expect(await finishEarly(db, { ...owner, answerCount: 0, result: { suggestsDirections: false, groups: [{ id: 'less_reflected', careers: [{ id: 'devops-engineer' }] }] } })).toBe(true), 409, 'SURVEY_NOT_COMPLETED', 'stopped_early'],
  ])('is refused for a survey that is %s, by the API and for the page, and nothing is saved', async (_, prepare, status, code, stored = 'in_progress') => {
    const who = await student();
    const { attemptId } = await begin(who);
    await prepare(await ownerOf(who, attemptId));
    const before = await storedAttempt(attemptId);
    expect(before.status).toBe(stored);
    for (const body of [{ responseType: 'aligned' }, { responseType: 'partial', preferredCareerIds: ['devops-engineer'] }, { responseType: 'different', suggestedRoles: ['Teacher'] }, { responseType: 'general_preference', suggestedRoles: ['Teacher'] }]) {
      const { status: got, body: reply } = await who.feedback(attemptId, body);
      expect([got, reply.error?.code]).toEqual([status, code]);
    }
    await expect(service().readForFeedback({ userId: who.id, attemptId })).rejects.toMatchObject({ code });
    expect(await db.select().from(feedback).where(eq(feedback.attemptId, attemptId))).toEqual([]);
    expect(await storedAttempt(attemptId)).toEqual(before);
  });

  it('is open for a completed survey, with or without a direction, and only for its student', async () => {
    const { who, attemptId, give } = await finished();
    expect(await service().readForFeedback({ userId: who.id, attemptId })).toMatchObject({ takesFeedback: true, feedback: null });
    await expect(service().readForFeedback({ userId: (await student()).id, attemptId })).rejects.toMatchObject({ code: 'SESSION_NOT_FOUND' });
    expect(await give({ responseType: 'aligned' })).toEqual([200, []]);
    const open = await finished({ result: { suggestsDirections: false, groups: [{ id: 'less_reflected', careers: [{ id: 'devops-engineer' }] }] } });
    // There is no direction to confirm.
    for (const body of [{ responseType: 'aligned' }, { responseType: 'general_preference' }]) expect(await open.give(body)).toEqual(refused);
    expect(await open.give({ responseType: 'general_preference', suggestedRoles: ['Teacher'] })).toEqual([200, ['Teacher']]);
  });

  it('is refused until the final result exists, also right after each completed stage', async () => {
    const who = await student();
    let { attemptId, session } = await begin(who);
    const tried = [];
    while (session.question) {
      const { body } = await who.answer(attemptId, choose(session.question));
      session = body.session;
      if (!body.completedStage) continue;
      tried.push(body.completedStage);
      const { status, body: reply } = await who.feedback(attemptId, { responseType: 'aligned' });
      expect([status, reply.error.code]).toEqual([409, 'RESULT_NOT_READY']);
    }
    expect([tried.slice(0, 3), tried.at(-1)]).toEqual([[1, 2, 3], 5]);
    expect(await db.select().from(feedback).where(eq(feedback.attemptId, attemptId))).toEqual([]);
    expect((await who.feedback(attemptId, { responseType: 'aligned' })).status).toBe(200);
  });

  it('keeps several career roles in order, from the list or not, and sending it again replaces them', async () => {
    const { give, kept, attemptId } = await finished();
    const roles = ['Data Analyst', 'Wildlife Film Maker', 'C++ Trainer', 'C# Trainer', 'डेटा विश्लेषक', 'AR/VR Developer'];
    expect(await give({ responseType: 'different', suggestedRoles: roles })).toEqual([200, roles]);
    expect(await kept()).toMatchObject({ responseType: 'different', preferredCareerIds: [], suggestedRoles: roles });
    expect(await give({ responseType: 'partial', preferredCareerIds: ['devops-engineer'] })).toEqual([200, []]);
    expect(await kept()).toMatchObject({ preferredCareerIds: ['devops-engineer'], suggestedRoles: [] });
    expect(await db.select().from(feedback).where(eq(feedback.attemptId, attemptId))).toHaveLength(1);
  });

  it('refuses a role of 26 characters and saves nothing of that request', async () => {
    const { give, kept } = await finished();
    const [fits, tooLong] = ['x'.repeat(25), 'x'.repeat(26)];
    expect(await give({ responseType: 'different', suggestedRoles: [fits] })).toEqual([200, [fits]]);
    expect(await give({ responseType: 'different', suggestedRoles: ['Teacher', tooLong] })).toEqual(refused);
    expect((await kept()).suggestedRoles).toEqual([fits]);
    // Characters count, not bytes or UTF-16 units, and spaces around a role do not.
    expect(await give({ responseType: 'different', suggestedRoles: [`  ${'न'.repeat(25)}  `, `a${'😀'.repeat(24)}`] })).toEqual([200, ['न'.repeat(25), `a${'😀'.repeat(24)}`]]);
    expect(await give({ responseType: 'different', suggestedRoles: ['न'.repeat(26)] })).toEqual(refused);
  });

  it('accepts no other text: no note, and nothing that is not a role', async () => {
    const { give, kept } = await finished();
    for (const extra of [{ notes: 'Free text' }, { notes: '' }, { comment: 'Free text' }]) expect(await give({ responseType: 'aligned', ...extra })).toEqual(refused);
    for (const suggestedRoles of ['Teacher', null, {}, [''], ['   '], ['123'], [7], [['Teacher']], ['Tea\0cher'], Array.from({ length: 11 }, (_, i) => `Role ${i}`)]) expect(await give({ responseType: 'different', suggestedRoles })).toEqual(refused);
    expect(await kept()).toBeNull();
    // A line break becomes a space, so one role never turns into two. The same role twice is saved once.
    expect(await give({ responseType: 'different', suggestedRoles: ['Data\nAnalyst', 'data analyst', 'Pilot'] })).toEqual([200, ['Data Analyst', 'Pilot']]);
    expect((await kept()).suggestedRoles).toEqual(['Data Analyst', 'Pilot']);
  });

  it('Yes needs nothing else, Partially and No need a direction or a role', async () => {
    const { give } = await finished();
    expect(await give({ responseType: 'aligned' })).toEqual([200, []]);
    expect(await give({ responseType: 'aligned', suggestedRoles: ['Teacher'] })).toEqual(refused);
    for (const responseType of ['partial', 'different']) {
      expect(await give({ responseType })).toEqual(refused);
      expect(await give({ responseType, preferredCareerIds: ['devops-engineer'] })).toEqual([200, []]);
      expect(await give({ responseType, suggestedRoles: ['Teacher'] })).toEqual([200, ['Teacher']]);
    }
  });

  it('changes nothing in the answers, the result, the stage insights or a later survey', async () => {
    const { who, attemptId, give } = await finished({ answered: true });
    const everything = async () => ({
      attempt: await storedAttempt(attemptId), answers: await storedAnswers(attemptId), result: await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId)),
      shown: (await who.result(attemptId)).body, insights: await Promise.all([1, 2, 3, 4, 5].map((stage) => service().readInsight({ userId: who.id, attemptId, stage }))),
    });
    const before = await everything();
    expect((await give({ responseType: 'different', preferredCareerIds: ['qa-testing'], suggestedRoles: ['Backend Engineer', 'Pilot'] }))[0]).toBe(200);
    expect(await everything()).toEqual(before);

    // The next survey of this student, with the same seed and answers, gives the same questions and result as without feedback.
    await endedDaysAgo(attemptId, 30);
    const again = await begin(who);
    await change(again.attemptId, { seed: before.attempt.seed });
    await answerAll(who, again.attemptId, (await who.read(again.attemptId)).body, choose);
    expect((await who.result(again.attemptId)).body).toEqual(before.shown);
    expect((await storedAnswers(again.attemptId)).map(({ itemId, category, optionId }) => [itemId, category, optionId])).toEqual(before.answers.map(({ itemId, category, optionId }) => [itemId, category, optionId]));
  });
});

describe('early completion', () => {
  it('with no answers: the engine reports insufficient evidence, and repeating it changes nothing', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    const first = await who.finish(attemptId);
    expect(first.body).toMatchObject({ state: 'stopped_early', answered: 0, question: null });
    expect((await who.finish(attemptId)).body.state).toBe('stopped_early');
    const { body: result } = await who.result(attemptId);
    expect(result).toMatchObject({ ended: 'stopped_early', suggestsDirections: false });
    expect(result.groups.map((group) => group.id)).toEqual(['insufficient_evidence']);
    expect((await who.answer(attemptId, reply(session.question))).body.error.code).toBe('SESSION_FINISHED');
    expect((await who.feedback(attemptId, { responseType: 'general_preference', suggestedRoles: ['Teacher'] })).body.error.code).toBe('SURVEY_NOT_COMPLETED');
    expect((await who.list())[0]).toMatchObject({ status: 'stopped_early', result: { suggestsDirections: false, leadingCareers: [] } });
  });
});

describe('"Finish now" at the closing questions', () => {
  const service = () => createAssessment({ db, mode: 'demonstration' });
  const isClosing = (question) => question.stage > 5;
  /** Answers a survey until `left` closing questions remain. The same seed asks the same questions. */
  async function closingWith(left, seed) {
    const who = await student();
    const { attemptId } = await begin(who);
    await change(attemptId, { seed });
    let { body: session } = await who.read(attemptId);
    let closing = 0;
    while (session.question && !(isClosing(session.question) && closing === 3 - left)) {
      if (isClosing(session.question)) closing += 1;
      ({ session } = (await who.answer(attemptId, choose(session.question))).body);
    }
    return { who, attemptId, session };
  }
  const saved = async (attemptId) => (await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId)))[0].result;
  it.each([1, 2, 3])('%i left: they are saved as skipped, and the engine completes the survey with the same result and insights', async (left) => {
    const seed = `closing-${left}`;
    const all = await closingWith(0, seed);
    expect(all.session.state).toBe('completed');
    const { who, attemptId, session } = await closingWith(left, seed);
    expect(session).toMatchObject({ state: 'in_progress', question: { stage: 6 } });
    const before = await storedAnswers(attemptId);
    expect(before).toHaveLength(session.answered);
    expect(latestCompleted(await who.list())).toBeNull();

    const { status, body } = await who.finish(attemptId);
    expect([status, body.state, body.question, body.answered]).toEqual([200, 'completed', null, session.answered + left]);

    // Every answer the student gave is untouched, and nothing is made up for the others.
    const after = await storedAnswers(attemptId);
    expect(after.slice(0, before.length)).toEqual(before);
    const rest = after.slice(before.length);
    expect(rest.map(({ position, status, category, optionId }) => [position, status, category, optionId])).toEqual(Array.from({ length: left }, (_, i) => [before.length + i, 'skipped', null, null]));
    expect(await storedAttempt(attemptId)).toMatchObject({ status: 'completed', answerCount: after.length, closedAt: expect.any(Date) });

    // The engine's own result, equal to that of the same student who answered everything.
    const [{ stageInsights, ...result }, { stageInsights: expectedInsights, ...expected }] = [await saved(attemptId), await saved(all.attemptId)];
    expect(result).toMatchObject({ ended: 'completed', questionsSeen: after.length });
    expect(result).toEqual(expected);
    const [{ body: shown }, { body: shownForAll }] = [await who.result(attemptId), await all.who.result(all.attemptId)];
    const notes = ({ learning, experience }) => [...learning, ...experience];
    expect(notes(shown)).toEqual(notes(shownForAll).map((note, i) => (i < 3 - left ? note : { ...note, answer: 'skipped' })));
    expect(stageInsights).toEqual(expectedInsights);
    expect(stageInsights.stages.at(-1).status).toBe('completed');
    expect(latestCompleted(await who.list())).toMatchObject({ attemptId, status: 'completed', questionsSeen: after.length, skipped: left });

    // It is completed, so it takes feedback, and that changes nothing in the result (checked below).
    expect((await who.feedback(attemptId, { responseType: 'aligned' })).status).toBe(200);
    // Repeating it, or answering a skipped question later, changes nothing.
    expect((await who.finish(attemptId)).body.state).toBe('completed');
    expect((await who.answer(attemptId, reply(session.question))).status).toBe(409);
    expect(await storedAnswers(attemptId)).toEqual(after);
    expect(await saved(attemptId)).toEqual({ stageInsights, ...result });
    // The insights stay after new questions and new engine code.
    const everyStage = () => Promise.all([1, 2, 3, 4, 5].map((stage) => service().readInsight({ userId: who.id, attemptId, stage })));
    const insights = await everyStage();
    await change(attemptId, { releaseId: await addRelease(db, { engineVersion: 'v0-long-gone', bankVersion: 'long-gone' }) });
    expect(await everyStage()).toEqual(insights);
    expect(insights.map(({ insight }) => insight)).toEqual([1, 2, 3, 4, 5].map((stage) => stageInsights.byStage[stage] ?? null));
  });

  it('on the question just before them the survey still ends early', async () => {
    // One survey shows where the closing questions start. The same one again stops at the question before.
    const last = (await closingWith(3, 'just-before')).session.answered - 1;
    const who = await student();
    const { attemptId } = await begin(who);
    await change(attemptId, { seed: 'just-before' });
    let { body: session } = await who.read(attemptId);
    while (session.answered < last) ({ session } = (await who.answer(attemptId, choose(session.question))).body);
    expect(session.question).toMatchObject({ stage: 5, position: last });
    expect((await who.finish(attemptId)).body).toMatchObject({ state: 'stopped_early', answered: last });
    expect(await storedAttempt(attemptId)).toMatchObject({ status: 'stopped_early', answerCount: last });
    expect(await storedAnswers(attemptId)).toHaveLength(last);
    expect((await who.result(attemptId)).body.ended).toBe('stopped_early');
    expect((await who.feedback(attemptId, { responseType: 'aligned' })).body.error.code).toBe('SURVEY_NOT_COMPLETED');
    expect(latestCompleted(await who.list())).toBeNull();
  });

  it('several at once, also together with an answer, complete the survey once', async () => {
    const { who, attemptId, session } = await closingWith(2, 'at-once');
    const [answer, ...ends] = await Promise.all([who.answer(attemptId, choose(session.question)), who.finish(attemptId), who.finish(attemptId), who.finish(attemptId)]);
    expect([200, 409]).toContain(answer.status);
    expect(ends.map(({ status, body }) => [status, body.state])).toEqual(Array(3).fill([200, 'completed']));
    const answers = await storedAnswers(attemptId);
    expect(answers.map(({ position }) => position)).toEqual(answers.map((_, i) => i));
    expect(answers).toHaveLength(session.answered + 2);
    expect(answers.at(-1).status).toBe('skipped');
    expect(await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId))).toHaveLength(1);
  });

  it('nobody else can end it', async () => {
    const { attemptId, session } = await closingWith(3, 'not-yours');
    const other = await student();
    expect((await other.finish(attemptId)).status).toBe(404);
    expect(await storedAttempt(attemptId)).toMatchObject({ status: 'in_progress', answerCount: session.answered });
  });
});

describe('repeated and simultaneous requests', () => {
  it('a repeated answer is confirmed once, a different one is refused', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    expect((await who.answer(attemptId, reply(session.question))).body.duplicate).toBe(false);
    const again = await who.answer(attemptId, reply(session.question));
    expect(again.body).toMatchObject({ duplicate: true, session: { answered: 1 } });
    const other = await who.answer(attemptId, reply(session.question, 1));
    expect([other.status, other.body.error.code]).toEqual([409, 'ANSWER_CONFLICT']);
    expect((await who.answer(attemptId, { ...reply(session.question), position: 7 })).body.error.code).toBe('OUT_OF_ORDER');
    expect((await who.answer(attemptId, { ...reply(again.body.session.question), itemId: 'made_up' })).body.error.code).toBe('OUT_OF_ORDER');
    expect(await storedAnswers(attemptId)).toHaveLength(1);
  });

  it('8 at once save one answer', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    const same = await Promise.all(Array.from({ length: 8 }, () => who.answer(attemptId, reply(session.question))));
    expect(same.map((r) => r.status)).toEqual(Array(8).fill(200));
    expect(same.filter((r) => !r.body.duplicate)).toHaveLength(1);
    const { question } = same[0].body.session;
    const different = await Promise.all([0, 1, 2, 3].map((pick) => who.answer(attemptId, reply(question, pick))));
    expect(different.map((r) => r.status).sort()).toEqual([200, 409, 409, 409]);
    expect(await storedAnswers(attemptId)).toHaveLength(2);
  });

  it('the last answer and "finish" are safe to repeat', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    let last;
    await answerAll(who, attemptId, session, (question) => (last = choose(question)));
    expect((await who.answer(attemptId, last)).body).toMatchObject({ duplicate: true, session: { state: 'completed' } });
    expect((await who.finish(attemptId)).body.state).toBe('completed');
    expect(await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId))).toHaveLength(1);
  });

  it('simultaneous starts create one attempt, and a second start resumes it', async () => {
    const who = await student();
    const starts = await Promise.all(Array.from({ length: 4 }, () => who.start()));
    expect(starts.map((r) => r.status).sort()).toEqual([200, 200, 200, 201]);
    expect(new Set(starts.map((r) => r.body.attemptId)).size).toBe(1);
    await who.answer(starts[0].body.attemptId, reply(starts[0].body.session.question));
    expect((await who.start()).body.session.answered).toBe(1);
  });
});

describe('who may see what', () => {
  it("another student's attempt does not exist for you", async () => {
    const [owner, other] = [await student(), await student()];
    const { attemptId, session } = await begin(owner);
    const tries = () => Promise.all([
      other.read(attemptId), other.answers(attemptId), other.answer(attemptId, reply(session.question)), other.finish(attemptId), other.result(attemptId), other.feedback(attemptId, { responseType: 'general_preference', suggestedRoles: ['Teacher'] }),
    ]);
    const unknown = (await other.read(randomUUID())).body;
    for (const r of await tries()) expect([r.status, r.body]).toEqual([404, unknown]);
    await owner.finish(attemptId);
    for (const r of await tries()) expect([r.status, r.body]).toEqual([404, unknown]);
    expect(await other.list()).toEqual([]);
    expect(await storedAnswers(attemptId)).toEqual([]);
    expect(await db.select().from(feedback).where(eq(feedback.attemptId, attemptId))).toEqual([]);
  });

  it('a student ID in the request is refused, never used', async () => {
    const [who, victim] = [await student(), await student()];
    expect((await who.start({ acknowledged: true, userId: victim.id })).status).toBe(400);
    const { attemptId, session } = await begin(who);
    expect((await who.answer(attemptId, { ...reply(session.question), userId: victim.id })).status).toBe(400);
    expect((await storedAttempt(attemptId)).userId).toBe(who.id);
    expect(await victim.list()).toEqual([]);
  });

  it('visitors get 401 everywhere', async () => {
    const attemptId = randomUUID();
    const all = await Promise.all([
      call(assessmentRoute.GET), call(assessmentRoute.POST, { body: { acknowledged: true } }), call(attemptsRoute.GET), call(attemptRoute.GET, { attemptId }), call(answersRoute.GET, { attemptId }),
      call(answersRoute.POST, { attemptId, body: {} }), call(finishRoute.POST, { attemptId, body: {} }), call(resultRoute.GET, { attemptId }), call(feedbackRoute.PUT, { attemptId, body: {} }),
      call(attemptsRoute.GET, { cookie: '__Secure-neon-auth.session_token=made-up.value' }),
    ]);
    for (const r of all) expect([r.status, r.body.error.code]).toEqual([401, 'UNAUTHENTICATED']);
  });

  it('requests from other sites and odd bodies are refused', async () => {
    const { cookie, ...who } = await student();
    const post = (body, headers) => call(assessmentRoute.POST, { cookie, body, headers });
    expect((await post({ acknowledged: true }, { origin: 'https://other.example' })).status).toBe(403);
    expect((await post({ acknowledged: true }, { 'content-type': 'text/plain' })).status).toBe(415);
    expect((await post('{')).status).toBe(400);
    expect((await post({})).status).toBe(400);
    expect((await post({ acknowledged: true, x: 'y'.repeat(20_000) })).status).toBe(413);
    expect((await who.read('1; drop table user')).status).toBe(404);
    expect(await who.list()).toEqual([]);
  });

  it('too many starts are refused', async () => {
    const who = await student();
    const statuses = [];
    for (let i = 0; i < 11; i++) statuses.push((await who.start()).status);
    expect(statuses).toEqual([201, ...Array(9).fill(200), 429]);
    // Everything else still works.
    expect((await who.overview()).status).toBe(200);
  });

  it('replies hold no scoring data, seed or internal ID', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    const { seed, releaseId } = await storedAttempt(attemptId);
    const replies = [await who.overview(), await who.start(), await who.read(attemptId), await who.answer(attemptId, reply(session.question)), await who.answers(attemptId), await who.finish(attemptId), await who.result(attemptId)];
    replies.push({ body: await who.list(), headers: replies[0].headers });
    for (const { body, headers } of replies) {
      expect(JSON.stringify(body)).not.toMatch(/targetId|keyedHigh|fingerprint|policyHash|similarity|domainTiers|token|seed|releaseId|userId/i);
      expect(JSON.stringify(body)).not.toContain(seed);
      expect(JSON.stringify(body)).not.toContain(releaseId);
      expect(headers.get('cache-control')).toBe('no-store');
    }
    expect(Object.keys(session.question).sort()).toEqual(['allowNotTriedYet', 'draft', 'itemId', 'kind', 'options', 'position', 'stage', 'stageIntro', 'stageTitle', 'text', 'why']);
  });
});

describe('attempts that cannot continue', () => {
  it('expired: refused, listed as expired, and a new start closes it', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    await who.answer(attemptId, reply(session.question));
    await change(attemptId, { expiresAt: new Date(Date.now() - 1000) });
    for (const r of [await who.read(attemptId), await who.answer(attemptId, reply(session.question, 1)), await who.finish(attemptId), await who.result(attemptId)]) {
      expect([r.status, r.body.error.code]).toEqual([410, 'SESSION_EXPIRED']);
    }
    expect((await who.overview()).body.activeAttempt).toBeNull();
    expect((await who.list())[0].status).toBe('expired');
    expect((await begin(who)).attemptId).not.toBe(attemptId);
    expect((await storedAttempt(attemptId)).status).toBe('expired');
    expect((await who.read(attemptId)).status).toBe(410);
  });

  it('other release: refused, never moved, and a new start closes it', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    const { releaseId } = await storedAttempt(attemptId);
    const [{ compatibilityKey }] = await db.select().from(assessmentRelease).where(eq(assessmentRelease.id, releaseId));
    // Even a release that differs only in wording: moving attempts is not enabled.
    const older = await addRelease(db, { compatibilityKey });
    await change(attemptId, { releaseId: older });
    const r = await who.answer(attemptId, reply(session.question));
    expect([r.status, r.body.error.code]).toEqual([409, 'VERSION_CHANGED']);
    expect((await who.list())[0].status).toBe('superseded');
    expect(await storedAttempt(attemptId)).toMatchObject({ status: 'in_progress', releaseId: older });
    await begin(who);
    expect(await storedAttempt(attemptId)).toMatchObject({ status: 'superseded', releaseId: older });
  });

  it('30 days without use are counted from the last answer', async () => {
    let time = Date.now();
    const assessment = createAssessment({ db, mode: 'demonstration', now: () => time });
    const userId = await addUser(db);
    const { attemptId, session } = await assessment.startAttempt({ userId, input: { acknowledged: true } });
    time += 29 * DAY;
    const { session: next } = await assessment.submitAnswer({ userId, attemptId, request: reply(session.question) });
    time += 29 * DAY;
    expect((await assessment.readAttempt({ userId, attemptId })).question).toEqual(next.question);
    time += DAY;
    await expect(assessment.readAttempt({ userId, attemptId })).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
  });
});

describe('new surveys closed', () => {
  const close = () => vi.stubEnv('ASSESSMENT_REGISTRATION', 'closed');
  afterEach(() => vi.unstubAllEnvs());

  it('a survey in progress is resumed, answered and completed as usual', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    await who.answer(attemptId, choose(session.question));
    close();
    const { body } = await who.overview();
    expect(body).toMatchObject({ available: true, registrationOpen: false, activeAttempt: { attemptId, session: { answered: 1 } } });
    const again = await who.start();
    expect([again.status, again.body.attemptId]).toEqual([200, attemptId]);
    expect((await who.answers(attemptId)).body.answers).toHaveLength(1);
    expect((await answerAll(who, attemptId, (await who.read(attemptId)).body, choose)).state).toBe('completed');
    expect((await who.result(attemptId)).status).toBe(200);
    expect((await who.start()).body.error.code).toBe('REGISTRATION_CLOSED');
  });

  it('a survey in progress can be finished early', async () => {
    const who = await student();
    const { attemptId } = await begin(who);
    close();
    expect((await who.finish(attemptId)).body.state).toBe('stopped_early');
    expect((await who.result(attemptId)).body.ended).toBe('stopped_early');
  });

  it('nobody can start a new one, and an expired or replaced one is refused but not closed', async () => {
    const [fresh, late, moved] = [await student(), await student(), await student()];
    const [a, b] = [await begin(late), await begin(moved)];
    await change(a.attemptId, { expiresAt: new Date(Date.now() - 1000) });
    await change(b.attemptId, { releaseId: await addRelease(db) });
    close();
    for (const who of [fresh, late, moved]) {
      const r = await who.start();
      expect([r.status, r.body.error.code]).toEqual([503, 'REGISTRATION_CLOSED']);
    }
    expect(await fresh.list()).toEqual([]);
    expect((await late.read(a.attemptId)).body.error.code).toBe('SESSION_EXPIRED');
    expect((await moved.read(b.attemptId)).body.error.code).toBe('VERSION_CHANGED');
    for (const { attemptId } of [a, b]) expect((await storedAttempt(attemptId)).status).toBe('in_progress');
    vi.unstubAllEnvs();
    expect((await fresh.overview()).body.registrationOpen).toBe(true);
    await begin(fresh);
  });

  it('only an empty value or "open" allows new surveys, and that never opens student mode', async () => {
    const { registrationOpen } = await import('../../src/server/assessment/engine.js');
    const read = (value) => { vi.stubEnv('ASSESSMENT_REGISTRATION', value); return registrationOpen(); };
    expect([undefined, '', 'open'].map(read)).toEqual([true, true, true]);
    expect(['closed', 'close', 'Open', 'false', ' '].map(read)).toEqual(Array(5).fill(false));
    const who = await addUser(db);
    const assessment = createAssessment({ db, mode: 'student', canStart: () => true });
    expect(assessment.availability()).toMatchObject({ available: false, registrationOpen: false });
    await expect(assessment.startAttempt({ userId: who, input: { acknowledged: true } })).rejects.toMatchObject({ code: 'RELEASE_BLOCKED' });
  });
});

describe('student mode', () => {
  it('stays closed and saves nothing, also for an attempt that exists', async () => {
    const releases = (await db.select().from(assessmentRelease)).length;
    const closed = createAssessment({ db, mode: 'student' });
    const who = await student();
    const { attemptId } = await begin(who);
    const { userId } = await storedAttempt(attemptId);
    expect(closed.availability()).toMatchObject({ available: false, mode: 'student', consent: null });
    const blocked = { code: 'RELEASE_BLOCKED' };
    await expect(closed.startAttempt({ userId, input: { acknowledged: true } })).rejects.toMatchObject(blocked);
    await expect(closed.readAttempt({ userId, attemptId })).rejects.toMatchObject(blocked);
    await expect(closed.finishAttempt({ userId, attemptId })).rejects.toMatchObject(blocked);
    expect(await closed.activeAttempt({ userId })).toBeNull();
    expect((await storedAttempt(attemptId)).status).toBe('in_progress');
    expect(await db.select().from(assessmentRelease)).toHaveLength(releases);
  });

  it('is the default, and only the exact word opens the demonstration', async () => {
    const { assessmentMode } = await import('../../src/server/assessment/engine.js');
    const modes = [undefined, '', 'student', 'Demonstration', 'true'].map((value) => {
      vi.stubEnv('ASSESSMENT_MODE', value);
      return assessmentMode();
    });
    vi.unstubAllEnvs();
    expect(modes).toEqual(Array(5).fill('student'));
    expect(assessmentMode()).toBe('demonstration');
  });

  it('marks the saved development release', async () => {
    const [release] = await db.select().from(assessmentRelease).where(eq(assessmentRelease.engineVersion, 'v2-dev-1'));
    expect(release).toMatchObject({ mode: 'demonstration', bankVersion: expect.any(String) });
  });
});

describe('database faults', () => {
  const lost = () => Object.assign(new Error('Failed query: select secret_table'), { cause: Object.assign(new Error('Connection terminated unexpectedly'), { code: 'ECONNRESET' }) });
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {});

  it('one lost connection is retried, and an answer is not saved twice', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    const transaction = db.transaction.bind(db);
    // The answer is saved, but the reply is lost.
    const spy = vi.spyOn(db, 'transaction').mockImplementationOnce(async (work) => { await transaction(work); throw lost(); });
    const r = await who.answer(attemptId, reply(session.question));
    spy.mockRestore();
    expect([r.status, r.body.duplicate, r.body.session.answered]).toEqual([200, true, 1]);
    expect(await storedAnswers(attemptId)).toHaveLength(1);
  });

  it('a longer fault gives 503 without details, and nothing is half saved', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    const spies = [quiet(), vi.spyOn(db, 'transaction').mockRejectedValue(lost())];
    const r = await who.answer(attemptId, reply(session.question));
    expect([r.status, r.body.error.code]).toEqual([503, 'BUSY']);
    expect(JSON.stringify(r.body)).not.toMatch(/secret|query|terminated/i);
    expect(JSON.stringify(spies[0].mock.calls)).not.toMatch(/secret/);
    for (const spy of spies) spy.mockRestore();
    expect((await who.read(attemptId)).body.answered).toBe(0);
    expect((await who.answer(attemptId, reply(session.question))).status).toBe(200);
  });

  it('a fault while checking the login gives 503, not "log in again"', async () => {
    const who = await student();
    const spies = [quiet(), vi.spyOn(console, 'warn').mockImplementation(() => {})];
    neon.fail(Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('secret host'), { code: 'ECONNREFUSED' }) }));
    const r = await who.overview();
    neon.fail(null);
    expect([r.status, r.body.error.code]).toEqual([503, 'BUSY']);
    expect(JSON.stringify(spies.map((spy) => spy.mock.calls))).not.toMatch(/secret/);
    for (const spy of spies) spy.mockRestore();
    expect((await who.overview()).status).toBe(200);
  });

  it('an unexpected error gives 500 without details', async () => {
    const who = await student();
    const { attemptId, session } = await begin(who);
    const spies = [quiet(), vi.spyOn(db, 'transaction').mockRejectedValue(new Error('answer 5 at secret host'))];
    const r = await who.answer(attemptId, reply(session.question));
    expect([r.status, r.body.error.code]).toEqual([500, 'INTERNAL']);
    expect(JSON.stringify([r.body, spies[0].mock.calls])).not.toMatch(/secret/);
    for (const spy of spies) spy.mockRestore();
  });
});

it('request checks agree with the engine', () => {
  const answer = { position: 0, itemId: 'a_1', status: 'answered', value: '3' };
  const bodies = [null, [], 'x', {}, answer, { ...answer, position: -1 }, { ...answer, position: 49 }, { ...answer, position: 50 }, { ...answer, position: 1.5 }, { ...answer, position: '0' }, { ...answer, itemId: 'a b' }, { ...answer, itemId: '' }, { ...answer, value: '' }, { ...answer, value: 3 }, { ...answer, value: 'x'.repeat(101) }, { ...answer, status: 'skipped' }, { position: 1, itemId: 'a', status: 'skipped' }, { position: 1, itemId: 'a', status: 'not_tried_yet' }, { position: 1, itemId: 'a', status: 'other' }, { ...answer, extra: 1 },
    { acknowledged: true }, { acknowledged: false }, { acknowledged: 'true' }, { acknowledged: true, consentVersion: 'v1' }, { acknowledged: true, consentVersion: 'v 1' }, { acknowledged: true, consentVersion: 1 }, { acknowledged: true, other: 1 }];
  for (const body of bodies) {
    expect(parseAnswer(body)).toEqual(engineHttp.parseAnswer(body));
    expect(parseStart(body)).toEqual(engineHttp.parseStart(body));
  }
});
