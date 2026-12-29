/** Going back in a survey and changing answers: the real API routes, engine, login and migrations, on an in-memory PostgreSQL. */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import * as assessmentRoute from '../../src/app/api/assessment/route.js';
import * as attemptRoute from '../../src/app/api/attempts/[attemptId]/route.js';
import * as answersRoute from '../../src/app/api/attempts/[attemptId]/answers/route.js';
import * as finishRoute from '../../src/app/api/attempts/[attemptId]/finish/route.js';
import * as resultRoute from '../../src/app/api/attempts/[attemptId]/result/route.js';
import { getAssessment } from '../../src/server/assessment/assessment.js';
import { createEngine } from '../../src/server/assessment/engine.js';
import { parseChange, parsePosition } from '../../src/server/assessment/requests.js';
import { assessmentAnswer, assessmentAttempt, assessmentResult } from '../../src/server/db/schema/index.js';
import { ORIGIN, startNeonAuth } from './fake-neon-auth.js';
import { addUser, createDatabase } from './helpers.js';

let neon;
let client;
let db;
const engine = createEngine('demonstration');

beforeAll(async () => {
  process.env.ASSESSMENT_MODE = 'demonstration';
  ({ client, db } = await createDatabase());
  neon = startNeonAuth(client);
  globalThis.__devtrackDb = { db };
}, 60_000);
afterAll(async () => {
  delete globalThis.__devtrackDb;
  await client.close();
});

async function call(handler, { method = 'GET', cookie, attemptId, query = '', body, origin = ORIGIN }) {
  const request = new Request(`${ORIGIN}/api/x${query}`, {
    method,
    headers: { ...(cookie && { cookie }), ...(body !== undefined && { 'content-type': 'application/json', origin }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const response = await handler(request, { params: Promise.resolve(attemptId === undefined ? {} : { attemptId }) });
  const reply = await response.json();
  return { status: response.status, body: reply, code: reply.error?.code };
}

async function student(role = 'student') {
  const id = await addUser(db, { role });
  const cookie = await neon.cookieFor(id);
  return {
    id,
    cookie,
    start: () => call(assessmentRoute.POST, { method: 'POST', cookie, body: { acknowledged: true } }),
    read: (attemptId) => call(attemptRoute.GET, { cookie, attemptId }),
    back: (attemptId, position) => call(attemptRoute.GET, { cookie, attemptId, query: `?position=${position}` }),
    answer: (attemptId, body) => call(answersRoute.POST, { method: 'POST', cookie, attemptId, body }),
    change: (attemptId, body, more) => call(answersRoute.PUT, { method: 'PUT', cookie, attemptId, body, ...more }),
    finish: (attemptId) => call(finishRoute.POST, { method: 'POST', cookie, attemptId, body: {} }),
    result: (attemptId) => call(resultRoute.GET, { cookie, attemptId }),
  };
}

const number = (text) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1000003, 7);
/** An answer that looks random but is the same in every run. */
const pick = (seed, question) => question.options[number(seed + question.itemId) % question.options.length].value;
const reply = ({ position, itemId }, value) => ({ position, itemId, status: 'answered', value });
const skip = ({ position, itemId }) => ({ position, itemId, status: 'skipped' });
const other = ({ question, answer }, turn = 0) => {
  const rest = question.options.filter(({ value }) => value !== answer.value);
  return reply(question, rest[turn % rest.length].value);
};

/** A new survey with this seed, answered by `pick` until `until(question)` is true. */
async function survey(seed, until, who) {
  who ??= await student();
  const { body: { attemptId } } = await who.start();
  await db.update(assessmentAttempt).set({ seed }).where(eq(assessmentAttempt.id, attemptId));
  let session = (await who.read(attemptId)).body;
  const seen = [];
  while (session.question && !until(session.question)) {
    seen.push(session.question);
    ({ session } = (await who.answer(attemptId, reply(session.question, pick(seed, session.question)))).body);
  }
  return { who, attemptId, session, seen };
}
const rows = (attemptId) => db.select().from(assessmentAnswer).where(eq(assessmentAnswer.attemptId, attemptId)).orderBy(assessmentAnswer.position);
const attemptOf = async (attemptId) => ({ ...(await db.select().from(assessmentAttempt).where(eq(assessmentAttempt.id, attemptId)))[0], answers: await rows(attemptId) });
const insightsOf = async (who, attemptId) => Promise.all([1, 2, 3, 4, 5].map((stage) => getAssessment().readInsight({ userId: who.id, attemptId, stage }).then(({ insight }) => insight)));
/** The saved answers are a survey that the engine itself could have led: this throws otherwise. */
async function expectValid(attemptId) {
  const attempt = await attemptOf(attemptId);
  expect(attempt.answers.map(({ position }) => position)).toEqual(attempt.answers.map((_, i) => i));
  expect(new Set(attempt.answers.map(({ itemId }) => itemId)).size).toBe(attempt.answers.length);
  expect(attempt.answerCount).toBe(attempt.answers.length);
  return engine.view(attempt);
}

/** Runs `first` after the next request has read the survey and before it saves, as a request in another window could. */
function slipIn(first) {
  const real = db.transaction.bind(db);
  const spy = vi.spyOn(db, 'transaction').mockImplementationOnce(async (work) => {
    await first();
    return real(work);
  });
  return () => { const calls = spy.mock.calls.length; spy.mockRestore(); return calls; };
}
/** A survey in an adaptive stage, and a change that keeps all its answers but leads to another open question. */
async function turningPoint(name) {
  for (let n = 1; n <= 10; n++) {
    const found = await survey(`${name}-${n}`, ({ stage, position }) => stage === 3 && position >= 27);
    const attempt = await attemptOf(found.attemptId);
    for (const question of found.seen.filter(({ stage }) => stage === 3)) {
      for (const { value } of question.options) {
        const { session, removed } = engine.changeAnswer(attempt, reply(question, value));
        if (removed.length === 0 && session.question?.position === found.session.question.position && session.question.itemId !== found.session.question.itemId) {
          return { ...found, change: reply(question, value), next: session.question };
        }
      }
    }
  }
  throw new Error('No survey has such a change.');
}

describe('going back', () => {
  it('shows each question as it was, with its answer, whether answered, skipped or not tried', async () => {
    const { who, attemptId, session, seen } = await survey('back-1', ({ position }) => position === 3);
    const skipped = session.question;
    const untried = (await who.answer(attemptId, skip(skipped))).body.session.question;
    const { session: now } = (await who.answer(attemptId, { ...skip(untried), status: 'not_tried_yet' })).body;
    for (const question of seen) {
      const { status, body } = await who.back(attemptId, question.position);
      expect(status).toBe(200);
      expect(body).toEqual({ session: { ...now, expiresAt: expect.any(String) }, earlier: { question, answer: { status: 'answered', value: pick('back-1', question) }, canChange: true } });
    }
    expect((await who.back(attemptId, 3)).body.earlier).toEqual({ question: skipped, answer: { status: 'skipped' }, canChange: true });
    expect((await who.back(attemptId, 4)).body.earlier).toEqual({ question: untried, answer: { status: 'not_tried_yet' }, canChange: true });
    // Looking back changes nothing, and a refresh leads to the question that is still open.
    expect((await who.read(attemptId)).body.question).toEqual(now.question);
    expect(await rows(attemptId)).toHaveLength(5);
  });

  it('refuses a position that has no answer or is none', async () => {
    const { who, attemptId } = await survey('back-2', ({ position }) => position === 2);
    expect((await who.back(attemptId, 2)).code).toBe('OUT_OF_ORDER');
    expect((await who.back(attemptId, 49)).code).toBe('OUT_OF_ORDER');
    for (const position of ['-1', '100', '1.5', 'x', '', '1&x=1e3x', ' 1']) {
      const { status } = await who.back(attemptId, encodeURIComponent(position));
      expect([position, status]).toEqual([position, 400]);
    }
    expect(['0', '49', '99', '007', '-1', null, undefined].map(parsePosition)).toEqual([0, 49, 99, undefined, undefined, undefined, undefined]);
  });

  it('works across stages: a completed stage can be read, not changed, and its insight stays', async () => {
    const { who, attemptId, session, seen } = await survey('back-3', ({ stage }) => stage === 3);
    const before = { insights: await insightsOf(who, attemptId), rows: await rows(attemptId) };
    expect(before.insights.map(Boolean)).toEqual([true, true, false, false, false]);
    for (const question of [seen[0], seen.find(({ stage }) => stage === 2), seen.at(-1)]) {
      const { earlier } = (await who.back(attemptId, question.position)).body;
      expect(earlier).toMatchObject({ question, canChange: false });
      for (const change of [other(earlier), skip(question)]) {
        const refused = await who.change(attemptId, { ...change, removes: 1 });
        expect([refused.status, refused.code]).toEqual([409, 'ANSWER_LOCKED']);
      }
      // Pressing Continue without a change is no change.
      expect((await who.change(attemptId, reply(question, earlier.answer.value))).body).toMatchObject({ saved: true, session: { answered: session.answered } });
    }
    expect({ insights: await insightsOf(who, attemptId), rows: await rows(attemptId) }).toEqual(before);
  });
});

describe('changing an answer', () => {
  it('replaces one record and touches no other, and the survey goes on at the same question', async () => {
    const { who, attemptId, session } = await survey('change-1', ({ position }) => position === 6);
    const before = await rows(attemptId);
    const { earlier } = (await who.back(attemptId, 2)).body;
    const change = other(earlier);
    const { status, body } = await who.change(attemptId, change);
    expect(status).toBe(200);
    expect(body).toMatchObject({ saved: true, completedStage: null, session: { answered: 6, question: session.question }, earlier: { question: { position: 3 }, answer: { status: 'answered' }, canChange: true } });
    const after = await rows(attemptId);
    expect(after.filter(({ position }) => position !== 2)).toEqual(before.filter(({ position }) => position !== 2));
    expect(after[2]).toMatchObject({ itemId: change.itemId, status: 'answered', category: Number(change.value) });
    expect(after[2].answeredAt.getTime()).toBeGreaterThan(before[2].answeredAt.getTime());
    // As after a refresh or a new login.
    expect((await who.back(attemptId, 2)).body.earlier.answer.value).toBe(change.value);
    // The last answer before the open question leads back to that question.
    const last = (await who.back(attemptId, 5)).body.earlier;
    expect((await who.change(attemptId, other(last))).body).toMatchObject({ earlier: null, session: { question: session.question } });
    await expectValid(attemptId);
  });

  it('a skipped question can be answered later, and an answer is taken away by Skip only after a question', async () => {
    const { who, attemptId, session } = await survey('change-2', ({ position }) => position === 2);
    await who.answer(attemptId, skip(session.question));
    expect((await who.change(attemptId, reply(session.question, session.question.options[0].value))).body).toMatchObject({ saved: true, session: { answered: 3 } });
    expect((await rows(attemptId))[2]).toMatchObject({ status: 'answered', category: 1 });

    const kept = await rows(attemptId);
    const asked = await who.change(attemptId, skip(session.question));
    expect(asked.body).toEqual({ saved: false, removes: [{ position: 2, text: session.question.text }] });
    expect(await rows(attemptId)).toEqual(kept);
    expect((await who.change(attemptId, { ...skip(session.question), removes: 1 })).body.saved).toBe(true);
    expect((await rows(attemptId))[2]).toMatchObject({ status: 'skipped', category: null });
    // Skipping it again asks for nothing and changes nothing.
    expect((await who.change(attemptId, skip(session.question))).body.saved).toBe(true);
    expect(await rows(attemptId)).toHaveLength(3);
  });

  it('refuses another question, a wrong value and unknown fields, and saves nothing of them', async () => {
    const { who, attemptId, seen } = await survey('change-3', ({ position }) => position === 3);
    const before = await rows(attemptId);
    const change = reply(seen[1], seen[1].options[0].value);
    for (const [body, code] of [
      [{ ...change, itemId: seen[0].itemId }, 'OUT_OF_ORDER'], [{ ...change, position: 3 }, 'OUT_OF_ORDER'], [{ ...change, position: 30 }, 'OUT_OF_ORDER'],
      [{ ...change, value: '9' }, 'INVALID_REQUEST'], [{ ...change, value: 'yes' }, 'INVALID_REQUEST'], [{ ...change, removes: -1 }, 'INVALID_REQUEST'],
      [{ ...change, removes: '1' }, 'INVALID_REQUEST'], [{ ...change, seed: 'x' }, 'INVALID_REQUEST'], [null, 'INVALID_REQUEST'], [[], 'INVALID_REQUEST'],
    ]) expect([body, (await who.change(attemptId, body)).code]).toEqual([body, code]);
    expect(await rows(attemptId)).toEqual(before);
    expect(parseChange(change)).toEqual({ ...change, removes: 0 });
  });
});

describe('the adaptive stages', () => {
  it('ask before answers are lost, keep every answer whose question still comes, and lead a valid survey to the same result as the engine alone', async () => {
    let lost = 0;
    let kept = 0;
    for (const seed of ['path-1', 'path-2', 'path-3', 'path-4', 'path-5', 'path-6']) {
      const who = await student();
      let { attemptId, session } = await survey(seed, ({ stage }) => stage === 3, who);
      for (let turn = 0; session.question; turn++) {
        const { stage, position } = session.question;
        // After most questions, back to an earlier one of the same stage.
        if (turn % 4 > 0 && turn < 60) {
          const { earlier } = (await who.back(attemptId, position - 1 - (turn % 5))).body;
          if (earlier.canChange) {
            const insights = await insightsOf(who, attemptId);
            const before = await rows(attemptId);
            const { question, answer } = earlier;
            const statuses = ['skipped', ...(question.allowNotTriedYet ? ['not_tried_yet'] : [])].filter((status) => status !== answer.status);
            const change = turn % 2 ? other(earlier, turn) : { ...skip(question), status: statuses.at(-1) };
            const isTakenAway = change.status === 'skipped' && answer.status === 'answered';
            let { body } = await who.change(attemptId, change);
            if (!body.saved) {
              const { removes } = body;
              expect(removes.length).toBeGreaterThan(0);
              expect(removes.filter(({ position }) => position <= change.position)).toEqual(isTakenAway ? [{ position: change.position, text: question.text }] : []);
              expect(await rows(attemptId)).toEqual(before);
              // Agreeing to another number is not enough.
              expect((await who.change(attemptId, { ...change, removes: removes.length + 1 })).body).toEqual({ saved: false, removes });
              ({ body } = await who.change(attemptId, { ...change, removes: removes.length }));
              const gone = removes.map(({ position }) => before[position].itemId).filter((itemId) => itemId !== change.itemId);
              lost += gone.length;
              expect((await rows(attemptId)).map(({ itemId }) => itemId).sort()).toEqual(before.map(({ itemId }) => itemId).filter((itemId) => !gone.includes(itemId)).sort());
            }
            expect(body.saved).toBe(true);
            const after = await rows(attemptId);
            for (const { attemptId: _, position: __, ...answer } of after.filter(({ itemId }) => itemId !== change.itemId)) {
              const { attemptId: ___, position: ____, ...old } = before.find(({ itemId }) => itemId === answer.itemId);
              expect(answer).toEqual(old);
              kept += 1;
            }
            expect(await expectValid(attemptId)).toEqual({ ...body.session, expiresAt: expect.any(String) });
            const completed = (await insightsOf(who, attemptId)).slice(0, stage - 1);
            expect(completed).toEqual(insights.slice(0, stage - 1));
            ({ session } = body);
          }
        }
        ({ session } = (await who.answer(attemptId, reply(session.question, pick(seed, session.question)))).body);
      }
      expect(session.state).toBe('completed');
      const attempt = await attemptOf(attemptId);
      const [{ result: { stageInsights, ...result } }] = await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId));
      const { learning, experience, ...alone } = engine.withAttempt(attempt, (token) => engine.service.getResult(token));
      expect(result).toEqual(JSON.parse(JSON.stringify(alone)));
      expect(stageInsights).toEqual(JSON.parse(JSON.stringify(engine.allInsights(attempt))));
    }
    // Both cases really happened.
    expect(lost).toBeGreaterThan(5);
    expect(kept).toBeGreaterThan(500);
  }, 60_000);

  it('a change that leaves its stage nothing more to ask completes the stage', async () => {
    const { who, attemptId, session, seen } = await survey('end-33', ({ position }) => position === 33);
    expect(session.question.stage).toBe(4);
    const { body } = await who.change(attemptId, reply(seen[31], '1'));
    expect(body).toMatchObject({ saved: true, completedStage: 4, session: { answered: 33, question: { stage: 5 } } });
    // A repeated request, for example after a lost connection, gives the same reply.
    expect((await who.change(attemptId, reply(seen[31], '1'))).body).toMatchObject({ saved: true, completedStage: 4 });
    expect((await insightsOf(who, attemptId))[3]).toMatchObject({ stage: 4, answered: 33 });
  });
});

describe('a survey that has ended', () => {
  it.each([['completed', () => false], ['stopped early', ({ position }) => position === 14]])('%s: nothing can be changed, and the result and insights stay', async (name, until) => {
    const { who, attemptId, seen } = await survey('over-1', until);
    if (name === 'stopped early') await who.finish(attemptId);
    const state = async () => [await attemptOf(attemptId), await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId)), (await who.result(attemptId)).body, await insightsOf(who, attemptId)];
    const before = await state();
    expect(before[1]).toHaveLength(1);
    for (const question of [seen[0], seen.at(-1)]) {
      expect((await who.back(attemptId, question.position)).code).toBe('SESSION_FINISHED');
      for (const { value } of question.options) expect((await who.change(attemptId, { ...reply(question, value), removes: 1 })).code).toBe('SESSION_FINISHED');
    }
    expect(await state()).toEqual(before);
  });
});

describe('several requests at once', () => {
  it('8 equal changes are one change', async () => {
    const { who, attemptId, seen } = await survey('race-1', ({ position }) => position === 5);
    const { earlier } = (await who.back(attemptId, 1)).body;
    const replies = await Promise.all(Array.from({ length: 8 }, () => who.change(attemptId, other(earlier))));
    expect(replies.map(({ status, body }) => [status, body.saved])).toEqual(Array(8).fill([200, true]));
    expect(await rows(attemptId)).toHaveLength(5);
    expect((await rows(attemptId))[1].itemId).toBe(seen[1].itemId);
  });

  it('two changes, a change with an answer, and a change with "Finish now" leave a valid survey', async () => {
    for (const n of [1, 2, 3]) {
      const { who, attemptId, session } = await survey(`race-2-${n}`, ({ stage, position }) => stage === 3 && position > 26);
      const [a, b] = await Promise.all([1, 3].map(async (back) => (await who.back(attemptId, session.question.position - back)).body.earlier));
      const agreed = async (change) => { const { body } = await who.change(attemptId, change); return body.saved === false ? who.change(attemptId, { ...change, removes: body.removes.length }) : body; };
      await Promise.all([agreed(other(a)), agreed(other(b)), who.answer(attemptId, reply(session.question, pick('r', session.question)))]);
      const { question } = await expectValid(attemptId);
      expect((await who.read(attemptId)).body.question).toEqual(question);

      const last = (await who.back(attemptId, question.position - 1)).body.earlier;
      await Promise.all([agreed(other(last)), who.finish(attemptId)]);
      const attempt = await attemptOf(attemptId);
      expect(attempt.status).toBe('stopped_early');
      const [{ result: { stageInsights, ...result } }] = await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId));
      const { learning, experience, ...alone } = engine.withAttempt(attempt, (token) => engine.service.getResult(token));
      // The result belongs to exactly the answers that are saved.
      expect(result).toEqual(JSON.parse(JSON.stringify(alone)));
    }
  }, 30_000);

  it('an answer that was worked out before a change is worked out again', async () => {
    const { who, attemptId, session, seen } = await survey('race-3', ({ position }) => position === 8);
    const { version, ...input } = { userId: who.id, attemptId, version: (await attemptOf(attemptId)).updatedAt };
    await who.change(attemptId, other({ question: seen[4], answer: { value: pick('race-3', seen[4]) } }));
    const { saveAnswer, finishEarly } = await import('../../src/server/assessment/store.js');
    const { releaseId } = await attemptOf(attemptId);
    const answer = { itemId: session.question.itemId, status: 'skipped' };
    expect(await saveAnswer(db, { ...input, releaseId, version, position: 8, answer, status: 'in_progress' })).toBe(false);
    expect(await finishEarly(db, { ...input, releaseId, version, answerCount: 8, result: {} })).toBe(false);
    expect((await who.answer(attemptId, skip(session.question))).status).toBe(200);
  });

  it('an answer is not saved when a change in between has led to another open question', async () => {
    const { who, attemptId, session, change, next } = await turningPoint('between');
    let changed;
    const done = slipIn(async () => { changed = await who.change(attemptId, change); });
    const late = await who.answer(attemptId, reply(session.question, session.question.options[0].value));
    done();
    expect(changed.body).toMatchObject({ saved: true, session: { question: next } });
    expect([late.status, late.code]).toEqual([409, 'OUT_OF_ORDER']);
    expect(await rows(attemptId)).toHaveLength(session.answered);
    expect((await expectValid(attemptId)).question).toEqual(next);
  });

  it('a change is worked out again when another change came in between, and both are kept', async () => {
    const { who, attemptId, seen } = await survey('between', ({ position }) => position === 6);
    const [a, b] = [1, 4].map((i) => other({ question: seen[i], answer: { value: pick('between', seen[i]) } }));
    const outdated = await attemptOf(attemptId);
    const done = slipIn(() => who.change(attemptId, a));
    expect((await who.change(attemptId, b)).body.saved).toBe(true);
    // The change in between, the refused attempt and the second attempt.
    expect(done()).toBe(3);
    const after = await attemptOf(attemptId);
    expect([after.answers[1].category, after.answers[4].category]).toEqual([Number(a.value), Number(b.value)]);
    await expectValid(attemptId);

    // The storage itself refuses answers that were worked out from an older state, although their number is the same.
    const { replaceAnswers } = await import('../../src/server/assessment/store.js');
    const { answers } = engine.changeAnswer(outdated, other({ question: seen[2], answer: { value: pick('between', seen[2]) } }));
    expect(await replaceAnswers(db, { attempt: outdated, answers })).toBe(false);
    expect(await attemptOf(attemptId)).toEqual(after);
  });

  it('a fault in the middle saves nothing', async () => {
    const { who, attemptId, seen } = await survey('fault', ({ position }) => position === 4);
    const before = await attemptOf(attemptId);
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const real = db.transaction.bind(db);
    const spy = vi.spyOn(db, 'transaction').mockImplementation((work) => real(async (tx) => {
      await work(tx);
      throw new Error('fault before the end');
    }));
    const { status } = await who.change(attemptId, other({ question: seen[1], answer: { value: pick('fault', seen[1]) } }));
    spy.mockRestore();
    quiet.mockRestore();
    expect(status).toBe(500);
    expect(await attemptOf(attemptId)).toEqual(before);
  });
});

describe('who may do it', () => {
  it('only the student of this survey, from this site', async () => {
    const { who, attemptId, seen } = await survey('who', ({ position }) => position === 3);
    const before = await rows(attemptId);
    const change = other({ question: seen[1], answer: { value: pick('who', seen[1]) } });
    const [stranger, boss] = [await student(), await student('super_admin')];
    expect([(await stranger.back(attemptId, 1)).status, (await stranger.change(attemptId, change)).status]).toEqual([404, 404]);
    expect([(await boss.back(attemptId, 1)).status, (await boss.change(attemptId, change)).status]).toEqual([404, 404]);
    expect((await who.change(attemptId, change, { cookie: undefined })).status).toBe(401);
    expect((await who.change(attemptId, change, { origin: 'https://example.com' })).code).toBe('FORBIDDEN_ORIGIN');
    expect(await rows(attemptId)).toEqual(before);
  });

  it('and the replies hold no scoring data, seed or internal ID', async () => {
    const { who, attemptId, seen } = await survey('secret-seed', ({ position }) => position === 3);
    const change = other({ question: seen[1], answer: { value: pick('secret-seed', seen[1]) } });
    const text = JSON.stringify([(await who.back(attemptId, 1)).body, (await who.change(attemptId, skip(seen[1]))).body, (await who.change(attemptId, change)).body]);
    expect(text).not.toMatch(/secret-seed|targetId|scoring|reverse|similarity|releaseId|policy|userId/i);
  });
});
