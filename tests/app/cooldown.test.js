/** The waiting time between two surveys, and the exceptions that a Super Admin gives. */
import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as assessmentRoute from '../../src/app/api/assessment/route.js';
import * as attemptsRoute from '../../src/app/api/attempts/route.js';
import * as answersRoute from '../../src/app/api/attempts/[attemptId]/answers/route.js';
import * as finishRoute from '../../src/app/api/attempts/[attemptId]/finish/route.js';
import * as resultRoute from '../../src/app/api/attempts/[attemptId]/result/route.js';
import * as cooldownRoute from '../../src/app/api/cooldown/route.js';
import * as exceptionRoute from '../../src/app/api/exceptions/[id]/route.js';
import * as grantRoute from '../../src/app/api/students/[id]/exception/route.js';
import { addDays, remainingText } from '../../src/lib/cooldown.js';
import { latestFinished } from '../../src/lib/result.js';
import { loadActor } from '../../src/server/access.js';
import { createAssessment } from '../../src/server/assessment/assessment.js';
import { finishEarly, saveAnswer, startAttempt, supersedeAttempt } from '../../src/server/assessment/store.js';
import { assessmentAttempt, assessmentException, assessmentSetting, auditLog, neonUser } from '../../src/server/db/schema/index.js';
import { TERMS_VERSION } from '../../src/server/people/consent.js';
import { grantException, listOtherStudents, listStudents } from '../../src/server/people/people.js';
import { browser } from './browser.js';
import { startNeonAuth } from './fake-neon-auth.js';
import { addCollege, addRelease, addUser, begin, createDatabase, databaseError, DAY, day, RESULT } from './helpers.js';

let client;
let db;
let neon;
let boss;
let releaseId;
beforeAll(async () => {
  process.env.ASSESSMENT_MODE = 'demonstration';
  ({ client, db } = await createDatabase());
  globalThis.__devtrackDb = { db };
  neon = startNeonAuth(client);
  boss = await person({ role: 'super_admin' });
  releaseId = await addRelease(db);
}, 60_000);
afterEach(() => db.delete(assessmentSetting));
afterAll(async () => {
  delete globalThis.__devtrackDb;
  await client.close();
});

/** Someone who is logged in. */
async function person(values) {
  const userId = await addUser(db, values);
  const who = browser(await neon.cookieFor(userId));
  return {
    ...who, userId,
    actor: () => loadActor(db, who.headers()),
    start: () => who.send(assessmentRoute.POST, { body: { acknowledged: true } }),
    overview: async () => (await who.send(assessmentRoute.GET, { method: 'GET' })).body,
    attempts: async () => (await who.send(attemptsRoute.GET, { method: 'GET' })).body.attempts,
    finish: (attemptId) => who.send(finishRoute.POST, { params: { attemptId }, body: {} }),
  };
}
/** A student whose last survey ended so long ago, by default a moment ago. */
async function waiting({ days = 0, ...values } = {}) {
  const who = await person(values);
  const { body: { attemptId } } = await who.start();
  expect((await who.finish(attemptId)).body.state).toBe('stopped_early');
  if (days) await db.update(assessmentAttempt).set({ closedAt: new Date(Date.now() - days * DAY) }).where(eq(assessmentAttempt.id, attemptId));
  return { ...who, attemptId };
}
const setDays = (days, who = boss) => who.send(cooldownRoute.PUT, { method: 'PUT', body: { days } });
const REASON = 'Lost the connection during the survey';
const grant = (student, body = { reason: REASON }, who = boss) => who.send(grantRoute.POST, { params: { id: student.userId }, body });
const revoke = (id, who = boss) => who.send(exceptionRoute.DELETE, { method: 'DELETE', params: { id } });
const exceptionsOf = ({ userId }) => db.select().from(assessmentException).where(eq(assessmentException.userId, userId)).orderBy(asc(assessmentException.createdAt));
const attemptsOf = ({ userId }) => db.select().from(assessmentAttempt).where(eq(assessmentAttempt.userId, userId)).orderBy(asc(assessmentAttempt.attemptNumber));
const lastAudit = async () => (await db.select().from(auditLog).orderBy(desc(auditLog.id)).limit(1))[0];
const audits = async () => (await db.select({ id: auditLog.id }).from(auditLog)).length;
const COOLDOWN = { status: 409, code: 'SURVEY_COOLDOWN' };

/** The same steps with chosen dates, directly on the store. */
async function studentAt() {
  const userId = await addUser(db);
  const start = (now) => begin(db, userId, releaseId, now);
  const answer = { itemId: 'q0', status: 'answered', category: 4 };
  return {
    userId, start,
    complete: ({ attempt }, now) => saveAnswer(db, { attemptId: attempt.id, userId, releaseId, position: 0, answer, status: 'completed', result: RESULT, now }),
    stop: ({ attempt }, now) => finishEarly(db, { attemptId: attempt.id, userId, releaseId, answerCount: 0, result: RESULT, now }),
    replace: ({ attempt }, now) => supersedeAttempt(db, { attemptId: attempt.id, userId, now }),
    allow: async () => (await db.insert(assessmentException).values({ userId, reason: REASON }).returning())[0].id,
  };
}
const before = (date) => new Date(date.getTime() - 1);

describe('30 days after a survey', () => {
  it.each(['complete', 'stop'])('one millisecond too early is refused, the exact time is not (%s)', async (end) => {
    const who = await studentAt();
    const first = await who.start(day(0));
    expect(await who[end](first, day(2))).toBe(true);
    // From the end of the survey, not from its start.
    for (const now of [day(2), day(3), day(30), before(day(32))]) expect(await who.start(now)).toEqual({ created: false, waitUntil: day(32) });
    expect(await attemptsOf(who)).toHaveLength(1);
    expect(await who.start(day(32))).toMatchObject({ created: true, attempt: { attemptNumber: 2 } });
  });

  it('the pages show the same moment as the start applies', async () => {
    const who = await studentAt();
    await who.complete(await who.start(day(0)), day(0));
    const at = (now) => createAssessment({ db, mode: 'demonstration', now: () => now.getTime() }).nextStart({ userId: who.userId });
    expect(await at(day(0))).toEqual({ waitUntil: day(30).toISOString(), remaining: '30 days', extra: false });
    expect(await at(before(day(30)))).toEqual({ waitUntil: day(30).toISOString(), remaining: 'less than 1 hour', extra: false });
    expect(await at(day(30))).toEqual({ waitUntil: null, remaining: null, extra: false });
  });

  it('counts from the last survey that ended, also when an exception allowed that one', async () => {
    const who = await studentAt();
    await who.complete(await who.start(day(0)), day(0));
    await who.allow();
    await who.stop(await who.start(day(10)), day(11));
    expect(await who.start(day(30))).toEqual({ created: false, waitUntil: day(41) });
    expect((await who.start(day(41))).created).toBe(true);
  });

  it('a survey in progress is continued, and nothing else can be started beside it', async () => {
    const who = await studentAt();
    const { attempt } = await who.start(day(0));
    expect(await who.start(day(29))).toMatchObject({ created: false, attempt: { id: attempt.id } });
    expect(await attemptsOf(who)).toHaveLength(1);
  });

  it('the first survey needs no wait', async () => {
    const who = await person();
    expect(await who.overview()).toMatchObject({ waitUntil: null, remaining: null, extra: false });
    expect((await who.start()).status).toBe(201);
  });
});

describe('surveys that expired or were replaced', () => {
  it('may be started again at once, as before', async () => {
    const [idle, replaced] = [await studentAt(), await studentAt()];
    await idle.start(day(0));
    expect((await idle.start(day(30))).created).toBe(true);
    await replaced.replace(await replaced.start(day(0)), day(1));
    expect((await replaced.start(day(1))).created).toBe(true);
    expect((await attemptsOf(idle)).map(({ status }) => status)).toEqual(['expired', 'in_progress']);
    expect((await attemptsOf(replaced)).map(({ status }) => status)).toEqual(['superseded', 'in_progress']);
  });

  it('do not shorten the wait after a finished one', async () => {
    await setDays(90);
    const who = await studentAt();
    await who.complete(await who.start(day(0)), day(0));
    await who.allow();
    // The extra survey is left alone until it expires. The student still waits for the finished one.
    await who.start(day(1));
    expect(await who.start(day(31))).toEqual({ created: false, waitUntil: day(90) });
    expect((await attemptsOf(who)).map(({ status }) => status)).toEqual(['completed', 'expired']);
    expect((await who.start(day(90))).created).toBe(true);
  });

  it('a replaced one gives back the start that it used, and only that one', async () => {
    const who = await studentAt();
    await who.complete(await who.start(day(0)), day(0));
    await who.allow();
    await who.replace(await who.start(day(1)), day(2));
    const again = await who.start(day(2));
    expect(again.created).toBe(true);
    await who.stop(again, day(3));
    expect(await who.start(day(3))).toEqual({ created: false, waitUntil: day(33) });
  });
});

describe('through the API', () => {
  it.each([['without a college', async () => ({})], ['of a college', async () => ({ collegeId: await addCollege(db) })], ['waiting for a college', async () => ({ collegeId: await addCollege(db), collegeStatus: 'pending' })]])('a student %s waits, and keeps every result', async (_, values) => {
    const who = await waiting(await values());
    expect(await who.start()).toMatchObject(COOLDOWN);
    const [attempt] = await who.attempts();
    const until = addDays(new Date(attempt.closedAt), 30).toISOString();
    expect(await who.overview()).toMatchObject({ waitUntil: until, remaining: '30 days', extra: false, activeAttempt: null });
    expect(attempt).toMatchObject({ attemptId: who.attemptId, status: 'stopped_early' });
    expect((await who.send(resultRoute.GET, { method: 'GET', params: { attemptId: who.attemptId } })).status).toBe(200);
    expect(latestFinished(await who.attempts())).toEqual(attempt);
  });

  it('skipping the closing questions counts as completed, and the wait begins', async () => {
    const who = await person();
    let { body: { attemptId, session } } = await who.start();
    while (session.question.stage <= 5) {
      const { position, itemId, options } = session.question;
      ({ body: { session } } = await who.send(answersRoute.POST, { params: { attemptId }, body: { position, itemId, status: 'answered', value: options[0].value } }));
    }
    expect((await who.finish(attemptId)).body.state).toBe('completed');
    expect(await who.start()).toMatchObject(COOLDOWN);
    expect((await who.overview()).remaining).toBe('30 days');
  });

  it('nothing in the request ends the wait', async () => {
    const who = await waiting();
    for (const extra of [{ now: '2030-01-01' }, { exception: true }, { waitUntil: null }, { force: true }]) expect((await who.send(assessmentRoute.POST, { body: { acknowledged: true, ...extra } })).status).toBe(400);
    expect(await attemptsOf(who)).toHaveLength(1);
  });

  it('30 days later it starts again', async () => {
    const who = await waiting({ days: 30 });
    expect((await who.overview()).waitUntil).toBeNull();
    expect((await who.start()).status).toBe(201);
  });
});

describe('the number of days', () => {
  it('is changed by a Super Admin for everyone at once, and on record', async () => {
    const who = await waiting({ days: 10 });
    expect(await who.start()).toMatchObject(COOLDOWN);
    expect(await setDays(12)).toMatchObject({ status: 200, body: { days: 12 } });
    expect(await lastAudit()).toMatchObject({ actorUserId: boss.userId, action: 'cooldown.change', details: { from: 30, to: 12 } });
    expect((await who.overview()).remaining).toBe('2 days');
    expect(await setDays(10)).toMatchObject({ status: 200 });
    expect(await lastAudit()).toMatchObject({ details: { from: 12, to: 10 } });
    const n = await audits();
    expect((await setDays(10)).status).toBe(200);
    expect(await audits()).toBe(n);
    expect((await who.start()).status).toBe(201);
    expect(await db.select().from(assessmentSetting)).toHaveLength(1);
  });

  it('0 means no wait', async () => {
    const who = await waiting();
    await setDays(0);
    expect((await who.overview()).waitUntil).toBeNull();
    expect((await who.start()).status).toBe(201);
  });

  it('is a whole number up to 365', async () => {
    for (const days of [-1, 366, 1.5, '30', null, undefined]) expect(await setDays(days)).toMatchObject({ status: 400, code: 'INVALID_REQUEST' });
    expect((await boss.send(cooldownRoute.PUT, { method: 'PUT', body: { days: 5, userId: randomUUID() } })).status).toBe(400);
    expect((await setDays(365)).status).toBe(200);
    expect(await databaseError(db.update(assessmentSetting).set({ cooldownDays: 366 }))).toContain('assessment_setting_cooldown_check');
    expect(await databaseError(db.insert(assessmentSetting).values({ id: 2, cooldownDays: 1 }))).toContain('assessment_setting_one_row_check');
  });
});

describe('an exception', () => {
  it('lets the student start exactly one survey', async () => {
    const who = await waiting();
    const { status, body: { id } } = await grant(who);
    expect(status).toBe(201);
    expect(await lastAudit()).toMatchObject({ actorUserId: boss.userId, action: 'exception.grant', targetUserId: who.userId, details: { exceptionId: id, waitUntil: expect.any(String) } });
    expect(await who.overview()).toMatchObject({ waitUntil: null, extra: true });

    const { status: started, body: { attemptId } } = await who.start();
    expect(started).toBe(201);
    expect(await exceptionsOf(who)).toMatchObject([{ id, reason: REASON, attemptId, revokedAt: null }]);
    expect(await lastAudit()).toMatchObject({ actorUserId: who.userId, action: 'exception.use', targetUserId: who.userId, details: { exceptionId: id, attemptId } });

    // "Start" now only opens this survey, and after it the wait begins again.
    expect(await who.start()).toMatchObject({ status: 200, body: { attemptId } });
    await who.finish(attemptId);
    expect(await who.start()).toMatchObject(COOLDOWN);
    expect(await who.overview()).toMatchObject({ remaining: '30 days', extra: false });
    expect(await attemptsOf(who)).toHaveLength(2);
  });

  it('needs a reason, which stays out of the audit log', async () => {
    const who = await waiting();
    for (const body of [{}, { reason: '' }, { reason: '    ' }, { reason: 'abcd' }, { reason: 'x'.repeat(301) }, { reason: 7 }, { reason: REASON, days: 5 }]) expect(await grant(who, body)).toMatchObject({ status: 400, code: 'INVALID_REQUEST' });
    expect(await exceptionsOf(who)).toEqual([]);
    expect((await grant(who)).status).toBe(201);
    expect(JSON.stringify(await db.select().from(auditLog))).not.toContain(REASON);
    expect(await databaseError(db.insert(assessmentException).values({ userId: boss.userId, reason: 'abcd' }))).toContain('assessment_exception_reason_check');
  });

  it('is given only to a student who has to wait, and one at a time', async () => {
    const [free, busy, who] = [await person(), await person(), await waiting()];
    await busy.start();
    const n = await audits();
    for (const student of [free, busy]) expect(await grant(student)).toMatchObject({ status: 409, code: 'CONFLICT' });
    for (const userId of [boss.userId, (await person({ role: 'staff', collegeId: await addCollege(db) })).userId, randomUUID()]) expect((await grant({ userId })).status).toBe(404);
    expect(await audits()).toBe(n);
    expect((await grant(who)).status).toBe(201);
    expect(await grant(who)).toMatchObject({ status: 409, code: 'CONFLICT' });
    expect(await databaseError(db.insert(assessmentException).values({ userId: who.userId, reason: REASON }))).toContain('assessment_exception_one_open_idx');
    expect(await exceptionsOf(who)).toHaveLength(1);
  });

  it('can be taken back until it is used', async () => {
    const who = await waiting();
    const { body: { id } } = await grant(who);
    expect((await revoke(id)).status).toBe(200);
    expect(await lastAudit()).toMatchObject({ actorUserId: boss.userId, action: 'exception.revoke', targetUserId: who.userId, details: { exceptionId: id } });
    expect(await who.start()).toMatchObject(COOLDOWN);
    expect((await revoke(id)).code).toBe('CONFLICT');

    const { body: { id: second } } = await grant(who);
    expect((await who.start()).status).toBe(201);
    expect((await revoke(second)).code).toBe('CONFLICT');
    expect((await revoke(randomUUID())).code).toBe('NOT_FOUND');
    expect((await exceptionsOf(who)).map(({ attemptId, revokedAt }) => [attemptId !== null, revokedAt !== null])).toEqual([[false, true], [true, false]]);
  });

  it('is not used up by a start that fails', async () => {
    const who = await waiting();
    await grant(who);
    const failing = createAssessment({ db, mode: 'demonstration', canStart: () => false });
    await expect(failing.startAttempt({ userId: who.userId, input: { acknowledged: true } })).rejects.toMatchObject({ code: 'REGISTRATION_CLOSED' });
    // The database refuses the attempt itself, after the exception was read.
    const [{ id }] = await attemptsOf(who);
    const releaseId = await addRelease(db);
    await expect(startAttempt(db, { userId: who.userId, releaseId, attempt: { id, seed: 'seed' }, termsVersion: TERMS_VERSION })).rejects.toThrow();
    await expect(startAttempt(db, { userId: who.userId, releaseId, attempt: { id: randomUUID(), seed: 'seed' }, termsVersion: 'never-accepted' })).rejects.toThrow();
    expect(await exceptionsOf(who)).toMatchObject([{ attemptId: null, revokedAt: null }]);
    expect((await who.start()).status).toBe(201);
  });


  it('many starts at once begin one survey and use it once', async () => {
    const who = await waiting();
    await grant(who);
    const replies = await Promise.all(Array.from({ length: 5 }, () => who.start()));
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(new Set(replies.map(({ body }) => body.attemptId)).size).toBe(1);
    expect(await attemptsOf(who)).toHaveLength(2);
    expect((await db.select().from(auditLog).where(and(eq(auditLog.action, 'exception.use'), eq(auditLog.targetUserId, who.userId))))).toHaveLength(1);
  });

  it('two Super Admins at once give one', async () => {
    const who = await waiting();
    const other = await person({ role: 'super_admin' });
    expect((await Promise.all([grant(who), grant(who, { reason: REASON }, other)])).map(({ status }) => status).sort()).toEqual([201, 409]);
  });

  it.each([['open', []], ['used', ['exception.use']], ['revoked', ['exception.revoke']]])('is deleted with the account, together with its reason (%s)', async (state, more) => {
    const who = await waiting();
    const { body: { id } } = await grant(who);
    if (state === 'used') expect((await who.start()).status).toBe(201);
    if (state === 'revoked') expect((await revoke(id)).status).toBe(200);
    expect(await databaseError(db.delete(neonUser).where(eq(neonUser.id, who.userId)))).toBe('no error');
    expect(await exceptionsOf(who)).toEqual([]);
    expect(await attemptsOf(who)).toEqual([]);
    const log = await db.select().from(auditLog).where(sql`${auditLog.details} ->> 'exceptionId' = ${id}`).orderBy(asc(auditLog.id));
    expect(log.map(({ action, targetUserId }) => [action, targetUserId])).toEqual(['exception.grant', ...more].map((action) => [action, null]));
  });
});

describe('an exception that nobody used', () => {
  const only = async (who) => (await exceptionsOf(who))[0];
  const expiries = ({ userId }) => db.select().from(auditLog).where(and(eq(auditLog.targetUserId, userId), eq(auditLog.action, 'exception.revoke')));

  it('can be used one millisecond before the wait ends, and has expired when it ends', async () => {
    const [early, late] = [await studentAt(), await studentAt()];
    for (const who of [early, late]) {
      await who.complete(await who.start(day(0)), day(0));
      await who.allow();
    }
    const extra = await early.start(before(day(30)));
    expect(await only(early)).toMatchObject({ attemptId: extra.attempt.id, revokedAt: null });
    // This start needs no exception, so it uses none.
    expect((await late.start(day(30))).created).toBe(true);
    expect(await only(late)).toMatchObject({ attemptId: null, revokedAt: day(30) });
    expect(await expiries(early)).toEqual([]);
    expect(await expiries(late)).toMatchObject([{ actorUserId: null, attemptId: null, details: { exceptionId: (await only(late)).id, expired: true } }]);
  });

  it('never shortens the wait after the next survey', async () => {
    const who = await studentAt();
    await who.complete(await who.start(day(0)), day(0));
    await who.allow();
    await who.stop(await who.start(day(45)), day(46));
    for (const now of [day(46), day(60), before(day(76))]) expect(await who.start(now)).toEqual({ created: false, waitUntil: day(76) });
    expect(await only(who)).toMatchObject({ attemptId: null, revokedAt: day(30) });
    // The new wait can have an exception of its own.
    await who.allow();
    expect((await who.start(day(47))).created).toBe(true);
    expect((await exceptionsOf(who)).map(({ attemptId }) => attemptId !== null)).toEqual([false, true]);
  });

  it('is no longer shown and cannot be revoked once the wait is over, also before the next start', async () => {
    const who = await waiting({ days: 29 });
    const { body: { id } } = await grant(who);
    const seen = async () => (await listOtherStudents(db, await boss.actor())).find(({ userId }) => userId === who.userId).next;
    expect((await seen()).exception.id).toBe(id);
    await db.update(assessmentAttempt).set({ closedAt: new Date(Date.now() - 30 * DAY) }).where(eq(assessmentAttempt.id, who.attemptId));
    expect(await seen()).toEqual({ inProgress: false, waitUntil: null, remaining: null, exception: null });
    expect(await who.overview()).toMatchObject({ waitUntil: null, extra: false });
    expect(await revoke(id)).toMatchObject({ status: 409, code: 'CONFLICT' });
    expect((await who.start()).status).toBe(201);
    expect((await only(who)).attemptId).toBeNull();
  });

  it('ends when a lower number of days ends the wait, and a higher one later does not bring it back', async () => {
    const [who, other] = [await waiting({ days: 10 }), await waiting({ days: 3 })];
    await grant(who);
    await grant(other);
    await setDays(5);
    expect((await only(who)).revokedAt).not.toBeNull();
    expect((await only(other)).revokedAt).toBeNull();
    await setDays(60);
    expect(await who.start()).toMatchObject(COOLDOWN);
    expect(await who.overview()).toMatchObject({ remaining: '50 days', extra: false });
    expect(await expiries(who)).toHaveLength(1);
    // The one whose wait never ended is still good, now for the longer wait.
    expect(await other.overview()).toMatchObject({ extra: true });
    expect((await other.start()).status).toBe(201);
    expect((await grant(who)).status).toBe(201);
    expect((await who.start()).status).toBe(201);
  });

  it('has expired with time, and a higher number of days does not bring it back either', async () => {
    const who = await waiting({ days: 29 });
    await grant(who);
    await db.update(assessmentAttempt).set({ closedAt: new Date(Date.now() - 31 * DAY) }).where(eq(assessmentAttempt.id, who.attemptId));
    await setDays(60);
    expect(await who.start()).toMatchObject(COOLDOWN);
    expect((await only(who)).revokedAt).not.toBeNull();
  });

  it('many starts at the end of the wait begin one survey and end it once', async () => {
    const who = await waiting({ days: 29 });
    await grant(who);
    await db.update(assessmentAttempt).set({ closedAt: new Date(Date.now() - 30 * DAY) }).where(eq(assessmentAttempt.id, who.attemptId));
    expect((await Promise.all(Array.from({ length: 5 }, () => who.start()))).map(({ status }) => status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(await only(who)).toMatchObject({ attemptId: null, revokedAt: expect.any(Date) });
    expect(await expiries(who)).toHaveLength(1);
  });

  it('a start that fails leaves nothing half done', async () => {
    const who = await waiting({ days: 29 });
    await grant(who);
    await db.update(assessmentAttempt).set({ closedAt: new Date(Date.now() - 30 * DAY) }).where(eq(assessmentAttempt.id, who.attemptId));
    await expect(startAttempt(db, { userId: who.userId, releaseId, attempt: { id: who.attemptId, seed: 'seed' }, termsVersion: TERMS_VERSION })).rejects.toThrow();
    expect(await expiries(who)).toEqual([]);
    expect(await who.overview()).toMatchObject({ waitUntil: null, extra: false });
  });
});

describe('who may see and change it', () => {
  it('staff and students can change nothing, for themselves or for others', async () => {
    const collegeId = await addCollege(db);
    const who = await waiting({ collegeId });
    const staff = await person({ role: 'staff', collegeId, permissions: ['students.view', 'students.approve', 'results.view'] });
    const { body: { id } } = await grant(who);
    const n = await audits();
    for (const visitor of [who, staff]) {
      for (const reply of [await setDays(0, visitor), await grant(who, { reason: REASON }, visitor), await revoke(id, visitor)]) expect(reply).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    }
    for (const reply of [await setDays(0, browser()), await grant(who, { reason: REASON }, browser()), await revoke(id, browser())]) expect(reply.status).toBe(401);
    expect(await audits()).toBe(n);
    expect(await db.select().from(assessmentSetting)).toEqual([]);
    expect(await exceptionsOf(who)).toMatchObject([{ attemptId: null, revokedAt: null }]);
  });

  it('a Super Admin sees when each student can start, staff do not', async () => {
    const collegeId = await addCollege(db);
    const [who, busy, free] = [await waiting({ collegeId }), await person({ collegeId }), await person({ collegeId })];
    await busy.start();
    const staff = await person({ role: 'staff', collegeId, permissions: ['students.view', 'results.view'] });
    const seenBy = async (viewer) => new Map((await listStudents(db, await viewer.actor(), collegeId)).map((student) => [student.userId, student]));
    const nothing = { inProgress: false, waitUntil: null, remaining: null, exception: null };
    let seen = await seenBy(boss);
    expect(seen.get(who.userId).next).toEqual({ ...nothing, waitUntil: (await who.overview()).waitUntil, remaining: '30 days' });
    expect(seen.get(busy.userId).next).toEqual({ ...nothing, inProgress: true });
    expect(seen.get(free.userId).next).toEqual(nothing);

    const { body: { id } } = await grant(who);
    seen = await seenBy(boss);
    expect(seen.get(who.userId).next.exception).toEqual({ id, reason: REASON, createdAt: expect.any(String) });
    for (const student of (await seenBy(staff)).values()) expect(student).not.toHaveProperty('next');
    expect(JSON.stringify([...(await seenBy(staff)).values()])).not.toContain(REASON);
    // The student learns only that one more survey is possible.
    expect(JSON.stringify(await who.overview())).not.toContain(REASON);

    const alone = await waiting();
    expect((await listOtherStudents(db, await boss.actor())).find(({ userId }) => userId === alone.userId).next.remaining).toBe('30 days');
  });

  it('a removed Super Admin can no longer give one', async () => {
    const [who, former] = [await waiting(), await person({ role: 'super_admin', status: 'suspended' })];
    expect((await grant(who, { reason: REASON }, former)).status).toBe(403);
    expect(await exceptionsOf(who)).toEqual([]);
    await expect(grantException(db, { actor: await boss.actor(), userId: former.userId, input: { reason: REASON } })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

it('the time left is rounded up', () => {
  const HOUR = DAY / 24;
  const left = (ms) => remainingText(new Date(day(0).getTime() + ms), day(0));
  expect([30 * DAY, 29 * DAY + 1, DAY + 1, DAY, 5 * HOUR - 1, HOUR + 1, HOUR, 1].map(left)).toEqual(['30 days', '30 days', '2 days', '24 hours', '5 hours', '2 hours', 'less than 1 hour', 'less than 1 hour']);
});
