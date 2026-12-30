/** Roles, colleges, staff permissions and invitations, through the real API routes. */
import { randomUUID } from 'node:crypto';
import { and, desc, eq, notInArray, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as singleAnswersRoute from '../../src/app/api/answers/[attemptId]/route.js';
import * as assessmentRoute from '../../src/app/api/assessment/route.js';
import * as attemptsRoute from '../../src/app/api/attempts/route.js';
import * as attemptRoute from '../../src/app/api/attempts/[attemptId]/route.js';
import * as answersRoute from '../../src/app/api/attempts/[attemptId]/answers/route.js';
import * as finishRoute from '../../src/app/api/attempts/[attemptId]/finish/route.js';
import * as resultRoute from '../../src/app/api/attempts/[attemptId]/result/route.js';
import * as authRoute from '../../src/app/api/auth/[action]/route.js';
import * as collegesRoute from '../../src/app/api/colleges/route.js';
import * as collegeRoute from '../../src/app/api/colleges/[id]/route.js';
import * as cooldownRoute from '../../src/app/api/cooldown/route.js';
import * as exceptionRoute from '../../src/app/api/exceptions/[id]/route.js';
import * as invitationsRoute from '../../src/app/api/invitations/route.js';
import * as invitationRoute from '../../src/app/api/invitations/[id]/route.js';
import * as acceptRoute from '../../src/app/api/invitations/accept/route.js';
import * as openRoute from '../../src/app/api/invitations/open/route.js';
import * as personRoute from '../../src/app/api/people/[id]/route.js';
import * as profileRoute from '../../src/app/api/profile/route.js';
import * as studentRoute from '../../src/app/api/students/[id]/route.js';
import * as grantRoute from '../../src/app/api/students/[id]/exception/route.js';
import { destinationOf, loadActor, problemOf } from '../../src/server/access.js';
import { finishEarly, saveAnswer } from '../../src/server/assessment/store.js';
import { assessmentAttempt, auditLog, invitation, studentProfile, userProfile } from '../../src/server/db/schema/index.js';
import { TERMS_VERSION } from '../../src/server/people/consent.js';
import { createInvitation, listInvitations } from '../../src/server/people/invitations.js';
import { listColleges, listOtherStudents, listStaff, listStudents, listSuperAdmins } from '../../src/server/people/people.js';
import { parseInvitation } from '../../src/server/people/requests.js';
import { browser } from './browser.js';
import { startNeonAuth } from './fake-neon-auth.js';
import { addCollege, addRelease, addUser, begin, createDatabase, databaseError, DAY, day, newPhone } from './helpers.js';

let client;
let db;
let neon;
/** A Super Admin. */
let boss;
beforeAll(async () => {
  ({ client, db } = await createDatabase());
  globalThis.__devtrackDb = { db };
  neon = startNeonAuth(client);
  boss = await person({ role: 'super_admin' });
}, 60_000);
afterAll(async () => {
  delete globalThis.__devtrackDb;
  await client.close();
});

/** A saved result that puts one career forward. */
const resultWith = (name) => ({ suggestsDirections: true, groups: [{ id: 'leading_stronger', careers: [{ id: name.toLowerCase().replace(' ', '-'), name }] }] });
const password = 'correct horse battery';
/** Someone who is logged in. */
async function person(values) {
  const userId = await addUser(db, values);
  const isStaff = ['staff', 'super_admin'].includes(values?.role);
  if (isStaff) await neon.addLogin(userId, { password });
  const who = browser(await neon.cookieFor(userId, { kind: isStaff ? 'password' : 'code' }));
  return { userId, ...who, actor: () => loadActor(db, who.headers()) };
}
/** A college with a staff member who has every permission, an approved and a waiting student. */
async function campus() {
  const collegeId = await addCollege(db);
  const [staff, student, waiting] = await Promise.all([
    person({ role: 'staff', collegeId, permissions: ['students.view', 'students.approve', 'results.view'] }),
    person({ role: 'student', collegeId }),
    person({ role: 'student', collegeId, collegeStatus: 'pending' }),
  ]);
  return { collegeId, staff, student, waiting };
}
const patch = (who, route, id, body) => who.send(route.PATCH, { method: 'PATCH', params: { id }, body });
const invite = (who, body) => who.send(invitationsRoute.POST, { body: { name: 'New Person', email: `${randomUUID()}@example.com`, permissions: [], ...body } });
const inviteAdmin = (who, email = `${randomUUID()}@example.com`) => who.send(invitationsRoute.POST, { body: { name: 'New Admin', email, role: 'super_admin' } });
const openAnswers = (who, attemptId) => who.send(singleAnswersRoute.POST, { params: { attemptId } });
/** Everything a Super Admin decides about a staff member. */
const place = (staff, collegeId, permissions, who = boss) => patch(who, personRoute, staff.userId, { collegeId, permissions });
const remove = (who, target) => who.send(personRoute.DELETE, { method: 'DELETE', params: { id: target.userId } });
const audits = async () => (await db.execute(sql`select count(*)::int as n from audit_log`)).rows[0].n;
const act = (who, action, body) => who.send(authRoute.POST, { params: { action }, body });
const tokenOf = (link) => link.split('#')[1];
const profileOf = async (userId) => (await db.select().from(userProfile).where(eq(userProfile.userId, userId)))[0];
const lastAudit = async () => (await db.select().from(auditLog).orderBy(desc(auditLog.id)).limit(1))[0];
const DETAILS = { name: 'Test Person', course: 'B.Tech', department: 'CSE', yearOfStudy: 1, graduationYear: 2030 };
const save = (who, body) => who.send(profileRoute.PUT, { method: 'PUT', body: { ...DETAILS, phoneNumber: newPhone(), ...body } });

describe('every route for every role', () => {
  const id = randomUUID();
  const ROUTES = {
    'GET assessment': [assessmentRoute.GET, { method: 'GET' }, ['student']],
    'GET attempts': [attemptsRoute.GET, { method: 'GET' }, ['student']],
    'GET one attempt': [attemptRoute.GET, { method: 'GET', params: { attemptId: id } }, ['student']],
    'PUT profile': [profileRoute.PUT, { method: 'PUT', body: {} }, ['student']],
    'POST colleges': [collegesRoute.POST, { body: {} }, ['super_admin']],
    'PATCH college': [collegeRoute.PATCH, { method: 'PATCH', params: { id }, body: {} }, ['super_admin']],
    'POST invitations': [invitationsRoute.POST, { body: {} }, ['super_admin']],
    'DELETE invitation': [invitationRoute.DELETE, { method: 'DELETE', params: { id } }, ['super_admin']],
    'PATCH person': [personRoute.PATCH, { method: 'PATCH', params: { id }, body: {} }, ['super_admin']],
    'DELETE person': [personRoute.DELETE, { method: 'DELETE', params: { id } }, ['super_admin']],
    'POST single answers': [singleAnswersRoute.POST, { params: { attemptId: id } }, ['super_admin']],
    'PUT cooldown': [cooldownRoute.PUT, { method: 'PUT', body: {} }, ['super_admin']],
    'POST exception': [grantRoute.POST, { params: { id }, body: {} }, ['super_admin']],
    'DELETE exception': [exceptionRoute.DELETE, { method: 'DELETE', params: { id } }, ['super_admin']],
    'PATCH student': [studentRoute.PATCH, { method: 'PATCH', params: { id }, body: {} }, ['super_admin', 'staff']],
  };
  let people;
  beforeAll(async () => {
    const { staff, student } = await campus();
    people = { super_admin: boss, staff, student };
  });

  it.each(Object.keys(ROUTES))('%s', async (name) => {
    const [handler, options, allowed] = ROUTES[name];
    expect((await browser().send(handler, options)).status).toBe(401);
    for (const [role, who] of Object.entries(people)) {
      const reply = await who.send(handler, options);
      // A role without access learns nothing. An allowed role gets past the check and fails on the empty body or unknown ID.
      if (allowed.includes(role)) expect([200, 400, 404]).toContain(reply.status);
      else expect(reply).toMatchObject({ status: 404, body: { error: { code: 'NOT_FOUND', message: 'We could not find this.' } } });
      if (allowed.includes(role) && options.body) expect(reply.code).toBe('INVALID_REQUEST');
    }
  });

  it.each(Object.keys(ROUTES).filter((name) => !name.startsWith('GET')))('%s refuses a request from another site', async (name) => {
    const [handler, options, [role]] = ROUTES[name];
    expect((await people[role].send(handler, { ...options, headers: { origin: 'https://other.example' } })).code).toBe('FORBIDDEN_ORIGIN');
  });
});

describe('one college never reaches another', () => {
  it('lists only its own people', async () => {
    const [a, b] = [await campus(), await campus()];
    const ids = async (viewer, ...college) => (await listStudents(db, await viewer.actor(), ...college)).map((s) => s.userId).sort();
    const studentsOfA = [a.student.userId, a.waiting.userId].sort();
    expect(await ids(a.staff)).toEqual(studentsOfA);
    // Even if a page asked for another college by mistake.
    expect(await ids(a.staff, b.collegeId)).toEqual([]);
    // A Super Admin sees each college by itself.
    expect(await ids(boss, a.collegeId)).toEqual(studentsOfA);
    expect(await ids(boss)).toEqual([]);
  });

  it('answers "not found" for every action on someone in another college, and changes nothing', async () => {
    const [a, b] = [await campus(), await campus()];
    const { body: { id: foreign } } = await invite(boss, { collegeId: b.collegeId });
    const before = await audits();
    const replies = [
      await patch(a.staff, studentRoute, b.waiting.userId, { decision: 'approve' }),
      await patch(a.staff, studentRoute, b.student.userId, { decision: 'reject' }),
      await patch(a.staff, personRoute, b.staff.userId, { status: 'suspended' }),
      await place(b.staff, a.collegeId, [], a.staff),
      await remove(a.staff, b.staff),
      await patch(a.staff, collegeRoute, b.collegeId, { status: 'suspended' }),
      await a.staff.send(invitationRoute.DELETE, { method: 'DELETE', params: { id: foreign } }),
    ];
    expect(replies.map(({ status }) => status)).toEqual(replies.map(() => 404));
    expect(await profileOf(b.waiting.userId)).toMatchObject({ collegeStatus: 'pending' });
    expect(await profileOf(b.staff.userId)).toMatchObject({ status: 'active', permissions: ['students.view', 'students.approve', 'results.view'] });
    expect(await audits()).toBe(before);
  });

  it('a college, role or user ID in the request is refused, not believed', async () => {
    const [a, b] = [await campus(), await campus()];
    expect((await patch(a.staff, studentRoute, b.waiting.userId, { decision: 'approve', collegeId: b.collegeId })).status).toBe(400);
    // A role is given only by an invitation, and never together with a college.
    for (const role of ['super_admin', 'college_admin', 'staff']) {
      expect((await invite(boss, { collegeId: a.collegeId, role })).status).toBe(400);
      expect((await patch(boss, personRoute, a.staff.userId, { role })).status).toBe(400);
      expect((await patch(boss, personRoute, a.staff.userId, { collegeId: a.collegeId, permissions: [], role })).status).toBe(400);
    }
    for (const extra of [{ role: 'staff' }, { collegeStatus: 'approved' }, { userId: b.student.userId }, { permissions: ['students.view'] }]) expect((await save(a.student, { collegeId: a.collegeId, ...extra })).status).toBe(400);
    expect(await profileOf(a.student.userId)).toMatchObject({ role: 'student', collegeId: a.collegeId });
  });

  it('students reach only their own survey', async () => {
    const { student, waiting } = await campus();
    const { body: { attemptId } } = await student.send(assessmentRoute.POST, { body: { acknowledged: true } });
    for (const route of [attemptRoute, answersRoute, resultRoute]) expect((await waiting.send(route.GET, { method: 'GET', params: { attemptId } })).status).toBe(404);
    expect((await student.send(attemptRoute.GET, { method: 'GET', params: { attemptId } })).status).toBe(200);
  });
});

describe('staff permissions', () => {
  it('decide what staff see and do, from the next request on', async () => {
    const { collegeId, staff, student, waiting } = await campus();
    const seen = async () => (await listStudents(db, await staff.actor())).map((s) => s.userId);
    const approve = () => patch(staff, studentRoute, waiting.userId, { decision: 'approve' });

    expect((await place(staff, collegeId, [])).status).toBe(200);
    expect(await seen()).toEqual([]);
    expect(await approve()).toMatchObject({ status: 403, code: 'FORBIDDEN' });

    await place(staff, collegeId, ['students.view']);
    expect(await seen()).toEqual([student.userId]);
    expect((await approve()).status).toBe(403);

    await place(staff, collegeId, ['students.approve']);
    expect(await seen()).toEqual([waiting.userId]);
    // Without permission to see approved students, they cannot be removed either.
    expect((await patch(staff, studentRoute, student.userId, { decision: 'reject' })).status).toBe(404);
    expect((await approve()).status).toBe(200);
    expect(await profileOf(waiting.userId)).toMatchObject({ collegeStatus: 'approved' });
    expect(await lastAudit()).toMatchObject({ actorUserId: staff.userId, action: 'membership.approve', targetUserId: waiting.userId });
  });

  it('results are shown only with the permission, only for approved students, and without answers', async () => {
    const { staff, student, waiting, collegeId } = await campus();
    const releaseId = await addRelease(db);
    for (const { userId } of [student, waiting]) {
      const { attempt } = await begin(db, userId, releaseId);
      await saveAnswer(db, { attemptId: attempt.id, userId, releaseId, position: 0, answer: { itemId: 'q0', status: 'answered', category: 4 }, status: 'completed', result: resultWith('Data Scientist'), now: day(1) });
    }
    const list = async (viewer) => Object.fromEntries((await listStudents(db, await viewer.actor(), collegeId)).map((s) => [s.userId, s]));
    const seen = await list(staff);
    expect(seen[student.userId]).toMatchObject({ phoneNumber: expect.stringMatching(/^\+91\d{10}$/), result: { suggestsDirections: true, leading: ['Data Scientist'], closedAt: day(1).toISOString() } });
    expect(seen[waiting.userId]).not.toHaveProperty('result');
    expect(seen[waiting.userId]).not.toHaveProperty('phoneNumber');
    expect(JSON.stringify(seen)).not.toMatch(/q0|category|attemptId/);
    // A Super Admin sees them in every college, also of a student who still waits.
    const all = await list(boss);
    for (const { userId } of [student, waiting]) expect(all[userId]).toMatchObject({ phoneNumber: expect.stringMatching(/^\+91\d{10}$/), result: { leading: ['Data Scientist'] } });
    expect(JSON.stringify(all)).not.toMatch(/q0|category/);
    await place(staff, collegeId, ['students.view']);
    expect((await list(staff))[student.userId]).not.toHaveProperty('result');
    // Seeing results includes seeing the students.
    await place(staff, collegeId, ['results.view']);
    expect(await profileOf(staff.userId)).toMatchObject({ permissions: ['students.view', 'results.view'], collegeId });
  });

  it('the result shown is the latest completed one, never hidden by a newer survey', async () => {
    const { staff, student, collegeId } = await campus();
    const releaseId = await addRelease(db);
    const start = async (n) => (await begin(db, student.userId, releaseId, day(n))).attempt.id;
    const complete = (attemptId, n, result) => saveAnswer(db, { attemptId, userId: student.userId, releaseId, position: 0, answer: { itemId: 'q0', status: 'answered', category: 4 }, status: 'completed', result, now: day(n) });
    const seenBy = async (viewer) => (await listStudents(db, await viewer.actor(), collegeId)).find(({ userId }) => userId === student.userId).result;
    const expectBoth = async (expected, attemptId) => {
      expect(await seenBy(staff)).toEqual(expected);
      expect(await seenBy(boss)).toEqual(expected && { ...expected, attemptId });
    };

    // No survey, one in progress, and one stopped early: no completed result.
    await expectBoth(null);
    const stopped = await start(0);
    await expectBoth(null);
    await finishEarly(db, { attemptId: stopped, userId: student.userId, releaseId, answerCount: 0, result: resultWith('Early Guess'), now: day(1) });
    await expectBoth(null);

    // Each new one starts after the waiting time.
    const first = await start(31);
    await complete(first, 32, { ...resultWith('Data Scientist'), mode: 'demonstration' });
    const completed = { closedAt: day(32).toISOString(), suggestsDirections: true, leading: ['Data Scientist'], isTest: true };
    await expectBoth(completed, first);
    // A newer one in progress, then stopped early.
    const second = await start(62);
    await expectBoth(completed, first);
    await finishEarly(db, { attemptId: second, userId: student.userId, releaseId, answerCount: 0, result: resultWith('Early Guess'), now: day(63) });
    await expectBoth(completed, first);

    // A newer completed one replaces it. This one was not made with draft questions.
    const third = await start(93);
    await complete(third, 94, { ...resultWith('Web Developer'), mode: 'student' });
    await expectBoth({ closedAt: day(94).toISOString(), suggestsDirections: true, leading: ['Web Developer'], isTest: false }, third);
    expect((await db.select().from(assessmentAttempt).where(eq(assessmentAttempt.userId, student.userId))).map(({ status }) => status).sort()).toEqual(['completed', 'completed', 'stopped_early', 'stopped_early']);
  });

  it('a survey that the engine ends before question 50 counts in full for staff and Super Admins', async () => {
    const { staff, student, collegeId } = await campus();
    let { body: { attemptId, session } } = await student.send(assessmentRoute.POST, { body: { acknowledged: true } });
    while (session.question) {
      const { position, itemId, options } = session.question;
      ({ body: { session } } = await student.send(answersRoute.POST, { params: { attemptId }, body: { position, itemId, status: 'answered', value: options[0].value } }));
    }
    expect(session.state).toBe('completed');
    expect(session.answered).toBeLessThan(50);
    const seenBy = async (viewer) => (await listStudents(db, await viewer.actor(), collegeId)).find(({ userId }) => userId === student.userId).result;
    const result = { closedAt: expect.any(String), suggestsDirections: expect.any(Boolean), leading: expect.any(Array), isTest: true };
    expect(await seenBy(staff)).toEqual(result);
    expect(await seenBy(boss)).toEqual({ ...result, attemptId });
    // Staff without the permission still see none.
    const colleague = await person({ role: 'staff', collegeId, permissions: ['students.view'] });
    expect(await seenBy(colleague)).toBeUndefined();
  });

  it('"Finish now" at the closing questions gives a completed result to staff and Super Admins, and before them none', async () => {
    const [{ staff, student, collegeId }, elsewhere] = await Promise.all([campus(), campus()]);
    const seenBy = async (viewer) => (await listStudents(db, await viewer.actor(), collegeId)).find(({ userId }) => userId === student.userId).result;
    /** Answers until `stop` says so, then finishes. */
    const surveyUntil = async (stop) => {
      let { body: { attemptId, session } } = await student.send(assessmentRoute.POST, { body: { acknowledged: true } });
      while (!stop(session.question)) {
        const { position, itemId, options } = session.question;
        ({ body: { session } } = await student.send(answersRoute.POST, { params: { attemptId }, body: { position, itemId, status: 'answered', value: options[0].value } }));
      }
      const { body } = await student.send(finishRoute.POST, { params: { attemptId }, body: {} });
      return { attemptId, state: body.state };
    };
    const early = await surveyUntil(({ stage }) => stage === 5);
    expect(early.state).toBe('stopped_early');
    expect([await seenBy(staff), await seenBy(boss)]).toEqual([null, null]);
    await db.update(assessmentAttempt).set({ closedAt: new Date(Date.now() - 30 * DAY) }).where(eq(assessmentAttempt.id, early.attemptId));

    const { attemptId, state } = await surveyUntil(({ stage }) => stage > 5);
    expect(state).toBe('completed');
    const result = { closedAt: expect.any(String), suggestsDirections: expect.any(Boolean), leading: expect.any(Array), isTest: true };
    expect(await seenBy(staff)).toEqual(result);
    expect(await seenBy(boss)).toEqual({ ...result, attemptId });
    // The skipped questions are shown as skipped, never as answers.
    const { body: { answers } } = await openAnswers(boss, attemptId);
    expect(answers.slice(-3).map(({ status, answer }) => [status, answer])).toEqual(Array(3).fill(['skipped', null]));

    // Not for a colleague without the permission, and not at all for another college.
    expect(await seenBy(await person({ role: 'staff', collegeId, permissions: ['students.view'] }))).toBeUndefined();
    expect((await listStudents(db, await elsewhere.staff.actor())).map(({ userId }) => userId)).not.toContain(student.userId);
    for (const who of [staff, elsewhere.staff, elsewhere.student]) {
      expect((await who.send(finishRoute.POST, { params: { attemptId }, body: {} })).status).toBe(404);
      expect((await openAnswers(who, attemptId)).status).toBe(404);
    }
  });

  it('single answers open only for a Super Admin, in words, and each opening is recorded', async () => {
    const { staff, student, waiting } = await campus();
    const { body: { attemptId, session } } = await student.send(assessmentRoute.POST, { body: { acknowledged: true } });
    const { position, itemId, prompt, text, options } = session.question;
    expect((await student.send(answersRoute.POST, { params: { attemptId }, body: { position, itemId, status: 'answered', value: options[0].value } })).status).toBe(200);
    const views = () => db.select().from(auditLog).where(and(eq(auditLog.action, 'answers.view'), eq(auditLog.attemptId, attemptId)));

    // Not for staff with every permission, and not here for the students themselves.
    for (const who of [staff, student, waiting]) expect((await openAnswers(who, attemptId)).status).toBe(404);
    expect((await openAnswers(browser(), attemptId)).status).toBe(401);
    expect(await views()).toEqual([]);

    const reply = await openAnswers(boss, attemptId);
    expect(reply).toMatchObject({ status: 200, body: { answers: [{ position: 0, text: prompt ?? text, status: 'answered', answer: options[0].label }] } });
    await openAnswers(boss, attemptId);
    expect(await views()).toMatchObject(Array(2).fill({ actorUserId: boss.userId, targetUserId: student.userId }));
    const before = await audits();
    expect((await openAnswers(boss, randomUUID())).status).toBe(404);
    expect(await audits()).toBe(before);
  });

  it('single answers of an older survey open without the words, which are gone', async () => {
    const { student } = await campus();
    const releaseId = await addRelease(db);
    const { attempt } = await begin(db, student.userId, releaseId);
    await saveAnswer(db, { attemptId: attempt.id, userId: student.userId, releaseId, position: 0, answer: { itemId: 'q0', status: 'answered', category: 4 }, status: 'in_progress', now: day(0) });
    expect((await openAnswers(boss, attempt.id)).body).toEqual({ answers: [{ position: 0, text: null, status: 'answered', answer: null }] });
  });

  it('are given only by a Super Admin, and only to staff', async () => {
    const { collegeId, staff, student } = await campus();
    await place(staff, collegeId, []);
    for (const who of [staff, student]) expect((await place(staff, collegeId, ['students.view'], who)).status).toBe(404);
    for (const target of [student, boss]) expect((await place(target, collegeId, ['students.view'])).status).toBe(404);
    expect((await place(staff, collegeId, ['everything'])).status).toBe(400);
    // The college and the permissions belong together.
    for (const half of [{ permissions: ['students.view'] }, { collegeId }]) expect((await patch(boss, personRoute, staff.userId, half)).status).toBe(400);
    expect(await profileOf(staff.userId)).toMatchObject({ collegeId, permissions: [] });
  });
});

describe('a Super Admin manages staff and students', () => {
  it('sees students without a college, whom no college sees', async () => {
    const { collegeId, staff, waiting } = await campus();
    const alone = await person({ role: null });
    expect((await save(alone, { unlistedCollegeName: 'Far Away College', acceptedVersion: TERMS_VERSION })).status).toBe(200);
    await patch(staff, studentRoute, waiting.userId, { decision: 'reject' });
    const seen = Object.fromEntries((await listOtherStudents(db, await boss.actor())).map((s) => [s.userId, s]));
    expect(seen[alone.userId]).toMatchObject({ unlistedCollegeName: 'Far Away College', phoneNumber: expect.stringMatching(/^\+91\d{10}$/), result: null });
    expect(seen[waiting.userId]).toMatchObject({ collegeStatus: 'rejected', collegeName: expect.any(String) });
    expect(Object.values(seen).filter(({ collegeStatus }) => ['approved', 'pending'].includes(collegeStatus))).toEqual([]);
    expect(await listOtherStudents(db, await staff.actor())).toEqual([]);
    expect((await listStudents(db, await boss.actor(), collegeId)).map((s) => s.userId)).not.toContain(waiting.userId);
  });

  it('sees every college and staff member with the right numbers', async () => {
    const { collegeId, staff } = await campus();
    expect((await listColleges(db)).find(({ id }) => id === collegeId)).toMatchObject({ staff: 1, students: 1, waiting: 1 });
    expect((await listStaff(db)).find(({ userId }) => userId === staff.userId)).toMatchObject({ collegeId, status: 'active' });
    // Only staff: no student and no Super Admin.
    const roles = await Promise.all((await listStaff(db)).map(async ({ userId }) => (await profileOf(userId)).role));
    expect(new Set(roles)).toEqual(new Set(['staff']));
  });

  it('moves a staff member to another college, where the access starts and the old one ends', async () => {
    const [a, b] = [await campus(), await campus()];
    const permissions = ['students.view', 'students.approve'];
    expect((await place(a.staff, b.collegeId, permissions)).status).toBe(200);
    expect((await listStudents(db, await a.staff.actor())).map((s) => s.userId).sort()).toEqual([b.student.userId, b.waiting.userId].sort());
    expect((await patch(a.staff, studentRoute, a.waiting.userId, { decision: 'approve' })).status).toBe(404);
    const log = await db.select().from(auditLog).where(eq(auditLog.targetUserId, a.staff.userId)).orderBy(auditLog.id);
    expect(log).toMatchObject([
      { action: 'user.college', actorUserId: boss.userId, collegeId: b.collegeId, details: { from: a.collegeId } },
      { action: 'user.permissions', actorUserId: boss.userId, collegeId: b.collegeId, details: { permissions } },
    ]);
    // Saving the same again is no change.
    const before = await audits();
    await place(a.staff, b.collegeId, permissions);
    expect(await audits()).toBe(before);
  });

  it('cannot move anyone to a college that is suspended or unknown', async () => {
    const { collegeId, staff } = await campus();
    for (const target of [await addCollege(db, { status: 'suspended' }), randomUUID()]) expect((await place(staff, target, [])).status).toBe(400);
    expect(await profileOf(staff.userId)).toMatchObject({ collegeId });
    // The permissions of someone whose own college is suspended can still change.
    await patch(boss, collegeRoute, collegeId, { status: 'suspended' });
    expect((await place(staff, collegeId, [])).status).toBe(200);
  });

  it('removes a staff member, who loses all access at once and can be invited again', async () => {
    const { collegeId, staff, student } = await campus();
    expect((await remove(boss, staff)).status).toBe(200);
    expect(await lastAudit()).toMatchObject({ action: 'user.remove', actorUserId: boss.userId, targetUserId: staff.userId, collegeId, details: { role: 'staff' } });
    expect((await listStaff(db)).map(({ userId }) => userId)).not.toContain(staff.userId);
    // The login still exists, but a password opens nothing without a role.
    expect(problemOf(await staff.actor())).toBe('CODE_ONLY');
    expect((await patch(staff, studentRoute, student.userId, { decision: 'reject' })).status).toBe(403);
    expect((await remove(boss, staff)).status).toBe(404);

    const { email } = await staff.actor();
    const { body: { link } } = await invite(boss, { email, collegeId, permissions: ['students.view'] });
    expect((await staff.send(acceptRoute.POST, { body: { token: tokenOf(link), password } })).status).toBe(200);
    expect(await staff.actor()).toMatchObject({ role: 'staff', collegeId, permissions: ['students.view'] });
  });

  it('removes no student, whose surveys would be lost', async () => {
    const { staff, student } = await campus();
    expect((await remove(boss, student)).status).toBe(404);
    for (const who of [staff, student]) expect((await remove(who, staff)).status).toBe(404);
    for (const target of [student, staff]) expect(await profileOf(target.userId)).toBeDefined();
  });

  it('approves, declines and removes the students of every college', async () => {
    const { collegeId, student, waiting } = await campus();
    expect((await patch(boss, studentRoute, waiting.userId, { decision: 'approve' })).status).toBe(200);
    expect(await lastAudit()).toMatchObject({ action: 'membership.approve', actorUserId: boss.userId, targetUserId: waiting.userId, collegeId });
    expect((await patch(boss, studentRoute, student.userId, { decision: 'reject' })).status).toBe(200);
    expect([(await profileOf(waiting.userId)).collegeStatus, (await profileOf(student.userId)).collegeStatus]).toEqual(['approved', 'rejected']);
  });
});

describe('Super Admins', () => {
  const setStatus = (who, target, status) => patch(who, personRoute, target.userId, { status });
  const isAdmin = eq(userProfile.role, 'super_admin');
  /** Suspends all other Super Admins, those of other tests too. */
  const onlyActive = (...people) => db.update(userProfile).set({ status: 'suspended' }).where(and(isAdmin, notInArray(userProfile.userId, people.map(({ userId }) => userId))));
  const active = async () => (await listSuperAdmins(db)).filter(({ status }) => status === 'active').map(({ userId }) => userId);
  afterEach(() => db.update(userProfile).set({ status: 'active' }).where(isAdmin));

  it('invite each other, and the new one can do the same as the first', async () => {
    const email = `${randomUUID()}@example.com`;
    const { status, body: { id, link } } = await inviteAdmin(boss, email.toUpperCase());
    expect(status).toBe(201);
    expect(await lastAudit()).toMatchObject({ action: 'invitation.create', actorUserId: boss.userId, collegeId: null, details: { invitationId: id, role: 'super_admin' } });
    expect((await listInvitations(db)).find((row) => row.id === id)).toMatchObject({ email, role: 'super_admin', collegeName: null });

    const who = browser();
    await act(who, 'sign-up', { name: 'New Admin', email, password, token: tokenOf(link) });
    await act(who, 'verify-email', { email, code: neon.codeFor(email) });
    expect((await who.send(acceptRoute.POST, { body: { token: tokenOf(link), password } })).body).toEqual({ role: 'super_admin' });
    const actor = await loadActor(db, who.headers());
    expect(destinationOf(actor)).toBe('/admin');
    expect(await lastAudit()).toMatchObject({ action: 'invitation.accept', actorUserId: actor.userId, details: { role: 'super_admin' } });
    expect((await listSuperAdmins(db)).map(({ userId }) => userId)).toEqual(expect.arrayContaining([boss.userId, actor.userId]));

    expect((await inviteAdmin(who)).status).toBe(201);
    expect((await invite(who, { collegeId: await addCollege(db) })).status).toBe(201);
    expect((await setStatus(who, boss, 'suspended')).status).toBe(200);
    expect(await inviteAdmin(boss)).toMatchObject({ status: 403, code: 'ACCOUNT_BLOCKED' });
    expect((await setStatus(who, boss, 'active')).status).toBe(200);
  });

  it('suspend, reinstate and remove each other, at once and on record', async () => {
    const other = await person({ role: 'super_admin' });
    for (const [status, action] of [['suspended', 'user.suspend'], ['active', 'user.reinstate']]) {
      expect((await setStatus(boss, other, status)).status).toBe(200);
      expect(destinationOf(await other.actor())).toBe(status === 'active' ? '/admin' : '/account');
      expect(await lastAudit()).toMatchObject({ action, actorUserId: boss.userId, targetUserId: other.userId, collegeId: null, details: { role: 'super_admin' } });
    }
    await other.send(collegesRoute.POST, { body: { name: `College ${randomUUID()}`, city: 'Pune' } });
    const { id: made } = await lastAudit();

    expect((await remove(boss, other)).status).toBe(200);
    expect(await lastAudit()).toMatchObject({ action: 'user.remove', actorUserId: boss.userId, targetUserId: other.userId, details: { role: 'super_admin' } });
    expect(problemOf(await other.actor())).toBe('CODE_ONLY');
    expect((await inviteAdmin(other)).status).toBe(403);
    // The log still says who did what before.
    expect((await db.select().from(auditLog).where(eq(auditLog.id, made)))[0]).toMatchObject({ action: 'college.create', actorUserId: other.userId });
    // And the way back is a new invitation.
    const { body: { link } } = await inviteAdmin(boss, (await other.actor()).email);
    expect((await other.send(acceptRoute.POST, { body: { token: tokenOf(link), password } })).status).toBe(200);
    expect((await other.actor()).role).toBe('super_admin');
  });

  it('the last active one stays, whatever is tried', async () => {
    const { staff } = await campus();
    const second = await person({ role: 'super_admin' });
    await onlyActive(boss);
    const before = await audits();
    // A suspended one does not count.
    for (const reply of [await setStatus(boss, boss, 'suspended'), await remove(boss, boss)]) expect(reply).toMatchObject({ status: 409, code: 'CONFLICT' });
    expect(await active()).toEqual([boss.userId]);
    expect(await audits()).toBe(before);
    // Everyone else can still be suspended or removed, also the suspended one.
    for (const target of [staff, second]) expect((await setStatus(boss, target, 'suspended')).status).toBe(200);
    for (const target of [staff, second]) expect((await remove(boss, target)).status).toBe(200);
    // With a second active one, the first may go.
    const third = await person({ role: 'super_admin' });
    expect((await setStatus(boss, boss, 'suspended')).status).toBe(200);
    expect(await active()).toEqual([third.userId]);
  });

  it('two who suspend or remove each other at the same moment do not both go', async () => {
    for (const run of [(a, b) => setStatus(a, b, 'suspended'), remove]) {
      const [a, b] = [await person({ role: 'super_admin' }), await person({ role: 'super_admin' })];
      await onlyActive(a, b);
      const replies = await Promise.all([run(a, b), run(b, a)]);
      expect(replies.filter(({ status }) => status === 200)).toHaveLength(1);
      expect(await active()).toHaveLength(1);
    }
  });

  it('nobody else can invite, suspend or remove one', async () => {
    const { staff, student } = await campus();
    for (const who of [staff, student]) {
      const replies = [await inviteAdmin(who), await setStatus(who, boss, 'suspended'), await setStatus(who, boss, 'active'), await remove(who, boss)];
      expect(replies.map(({ status }) => status)).toEqual([404, 404, 404, 404]);
    }
    expect(await profileOf(boss.userId)).toMatchObject({ role: 'super_admin', status: 'active' });
  });

  it('an invitation can be withdrawn, and never changes the role of someone who has one', async () => {
    const { body: { id, link } } = await inviteAdmin(boss);
    expect((await boss.send(invitationRoute.DELETE, { method: 'DELETE', params: { id } })).status).toBe(200);
    expect(await lastAudit()).toMatchObject({ action: 'invitation.revoke', details: { invitationId: id, role: 'super_admin' } });
    expect((await browser().send(openRoute.POST, { body: { token: tokenOf(link) } })).status).toBe(410);

    const { staff, student } = await campus();
    expect(await inviteAdmin(boss, (await staff.actor()).email)).toMatchObject({ code: 'CONFLICT', body: { error: { message: expect.stringContaining('remove them from the staff first') } } });
    expect((await inviteAdmin(boss, (await student.actor()).email)).code).toBe('CONFLICT');
    // After that it works, with the same login.
    await remove(boss, staff);
    const { body } = await inviteAdmin(boss, (await staff.actor()).email);
    expect((await staff.send(acceptRoute.POST, { body: { token: tokenOf(body.link), password } })).status).toBe(200);
    expect(await staff.actor()).toMatchObject({ role: 'super_admin', collegeId: null, permissions: [] });
  });
});

describe('suspension', () => {
  it('stops a person at once and can be undone', async () => {
    const { staff } = await campus();
    expect((await patch(boss, personRoute, staff.userId, { status: 'suspended' })).status).toBe(200);
    expect(await patch(staff, studentRoute, randomUUID(), { decision: 'approve' })).toMatchObject({ status: 403, code: 'ACCOUNT_BLOCKED' });
    expect(destinationOf(await staff.actor())).toBe('/account');
    expect((await patch(boss, personRoute, staff.userId, { status: 'active' })).status).toBe(200);
    expect(problemOf(await staff.actor())).toBeNull();
    expect(await lastAudit()).toMatchObject({ action: 'user.reinstate', targetUserId: staff.userId });
  });

  it('of a college stops its staff, but not its students', async () => {
    const { collegeId, staff, student, waiting } = await campus();
    expect((await patch(boss, collegeRoute, collegeId, { status: 'suspended' })).status).toBe(200);
    expect(problemOf(await staff.actor())).toBe('COLLEGE_SUSPENDED');
    expect((await patch(staff, studentRoute, waiting.userId, { decision: 'approve' })).code).toBe('ACCOUNT_BLOCKED');
    expect((await student.send(assessmentRoute.GET, { method: 'GET' })).status).toBe(200);
    expect((await invite(boss, { collegeId })).status).toBe(404);
  });

  it('is out of reach for staff', async () => {
    const { staff, student } = await campus();
    for (const target of [student, staff]) expect((await patch(staff, personRoute, target.userId, { status: 'suspended' })).status).toBe(404);
    expect((await patch(boss, personRoute, student.userId, { status: 'suspended' })).status).toBe(200);
  });
});

describe('colleges', () => {
  it('are created by a Super Admin, once per city', async () => {
    const add = (name, city) => boss.send(collegesRoute.POST, { body: { name, city } });
    expect((await add('  Green   Valley College ', 'Pune')).status).toBe(201);
    expect(await add('GREEN VALLEY COLLEGE', 'pune')).toMatchObject({ status: 409, code: 'CONFLICT' });
    expect((await add('Green Valley College', 'Delhi')).status).toBe(201);
    expect((await add('X', 'Delhi')).status).toBe(400);
  });
});

describe('the student profile', () => {
  const newcomer = () => person({ role: null });

  it('needs the notice once, and makes a student who waits for the college', async () => {
    const who = await newcomer();
    const collegeId = await addCollege(db);
    expect(await save(who, { collegeId })).toMatchObject({ status: 403, code: 'CONSENT_REQUIRED' });
    expect(await profileOf(who.userId)).toBeUndefined();
    expect(await save(who, { collegeId, phoneNumber: '+91 98765-43210', acceptedVersion: TERMS_VERSION })).toMatchObject({ status: 200, body: { collegeStatus: 'pending' } });
    expect(await profileOf(who.userId)).toMatchObject({ role: 'student', status: 'active', collegeId, collegeStatus: 'pending', permissions: [] });
    const [details] = await db.select().from(studentProfile).where(eq(studentProfile.userId, who.userId));
    expect(details).toMatchObject({ phoneNumber: '+919876543210' });
  });

  it.each([
    ['a short phone number', { phoneNumber: '12345' }], ['an Indian number that cannot exist', { phoneNumber: '+911234567890' }], ['no college', { unlistedCollegeName: undefined }],
    ['two colleges', { collegeId: randomUUID() }], ['a wrong year', { yearOfStudy: 9 }], ['a year as text', { graduationYear: '2028' }], ['no name', { name: ' ' }],
  ])('refuses %s', async (_, change) => {
    const who = await newcomer();
    expect((await save(who, { unlistedCollegeName: 'My College', acceptedVersion: TERMS_VERSION, ...change })).status).toBe(400);
    expect(await profileOf(who.userId)).toBeUndefined();
  });

  it('someone who is not at a college needs no study details, and can join or leave a college later', async () => {
    const who = await newcomer();
    const plain = (more) => who.send(profileRoute.PUT, { method: 'PUT', body: { name: 'Test Person', phoneNumber: newPhone(), ...more } });
    const details = async () => (await db.select().from(studentProfile).where(eq(studentProfile.userId, who.userId)))[0];
    const nothing = { course: null, department: null, yearOfStudy: null, graduationYear: null, rollNumber: null, unlistedCollegeName: null };
    // Leaving the details out is not enough, and the two do not mix.
    for (const body of [{}, { notStudying: false }, { notStudying: 'true' }, { notStudying: true, course: 'B.Tech' }, { notStudying: true, collegeId: randomUUID() }]) expect((await plain({ ...body, acceptedVersion: TERMS_VERSION })).status).toBe(400);
    expect(await plain({ notStudying: true })).toMatchObject({ status: 403, code: 'CONSENT_REQUIRED' });
    expect(await plain({ notStudying: true, acceptedVersion: TERMS_VERSION })).toMatchObject({ status: 200, body: { collegeStatus: null } });
    expect(await details()).toMatchObject(nothing);
    expect(problemOf(await who.actor())).toBeNull();
    expect((await listOtherStudents(db, await boss.actor())).find(({ userId }) => userId === who.userId)).toMatchObject({ course: null, collegeStatus: null });

    const { collegeId, staff } = await campus();
    expect((await save(who, { collegeId, rollNumber: '7' })).body).toEqual({ collegeStatus: 'pending' });
    expect((await listStudents(db, await staff.actor())).map(({ userId }) => userId)).toContain(who.userId);
    expect((await plain({ notStudying: true })).body).toEqual({ collegeStatus: null });
    expect(await details()).toMatchObject(nothing);
    expect((await listStudents(db, await staff.actor())).map(({ userId }) => userId)).not.toContain(who.userId);
    // The database refuses half of the details.
    expect(await databaseError(db.update(studentProfile).set({ course: 'B.Tech' }).where(eq(studentProfile.userId, who.userId)))).toMatch(/student_profile_study_check/);
  });

  it('one phone number belongs to one account, however it is written', async () => {
    const [first, second] = [await newcomer(), await newcomer()];
    const details = { unlistedCollegeName: 'My College', acceptedVersion: TERMS_VERSION };
    expect((await save(first, { ...details, phoneNumber: '99887 76655' })).status).toBe(200);
    expect(await save(second, { ...details, phoneNumber: '+91 99887-76655' })).toMatchObject({ status: 409, code: 'CONFLICT', body: { error: { message: expect.stringContaining('phone number') } } });
    // Nothing of the refused profile is left.
    expect(await profileOf(second.userId)).toBeUndefined();
    expect((await save(second, details)).status).toBe(200);
    // Someone's own number stays theirs, and a number that was given up is free again.
    expect((await save(first, { unlistedCollegeName: 'My College', phoneNumber: '99887 76655', course: 'M.Tech' })).status).toBe(200);
    expect((await save(second, { unlistedCollegeName: 'My College', phoneNumber: '99887 76655' })).status).toBe(409);
    expect((await save(first, { unlistedCollegeName: 'My College' })).status).toBe(200);
    expect((await save(second, { unlistedCollegeName: 'My College', phoneNumber: '99887 76655' })).status).toBe(200);
  });

  it('keeps the approval when other details change, and asks again after a change of college', async () => {
    const [a, b] = [await campus(), await campus()];
    expect((await save(a.student, { collegeId: a.collegeId, course: 'M.Tech' })).body).toEqual({ collegeStatus: 'approved' });
    expect((await save(a.student, { collegeId: b.collegeId })).body).toEqual({ collegeStatus: 'pending' });
    expect((await listStudents(db, await a.staff.actor())).map((s) => s.userId)).not.toContain(a.student.userId);
    expect((await listStudents(db, await b.staff.actor())).find((s) => s.userId === a.student.userId)).toMatchObject({ collegeStatus: 'pending' });
    expect((await save(a.student, { unlistedCollegeName: 'Elsewhere' })).body).toEqual({ collegeStatus: null });
  });

  it('cannot choose a college that is suspended or unknown', async () => {
    const who = await newcomer();
    for (const collegeId of [await addCollege(db, { status: 'suspended' }), randomUUID()]) expect((await save(who, { collegeId, acceptedVersion: TERMS_VERSION })).status).toBe(400);
    expect(await profileOf(who.userId)).toBeUndefined();
  });

  it('changes the name at Neon Auth, which keeps it', async () => {
    const who = await newcomer();
    expect((await save(who, { unlistedCollegeName: 'My College', name: 'Another  Name', acceptedVersion: TERMS_VERSION })).status).toBe(200);
    expect((await who.actor()).name).toBe('Another Name');
  });
});

describe('invitations', () => {
  const accept = (who, token, pass = password) => who.send(acceptRoute.POST, { body: { token, password: pass } });
  const open = (token) => browser().send(openRoute.POST, { body: { token } });
  /** What the invitation page does for someone without an account. */
  async function register(email, token) {
    const who = browser();
    await act(who, 'sign-up', { name: 'New Person', email, password, token });
    await act(who, 'verify-email', { email, code: neon.codeFor(email) });
    return who;
  }

  it('a Super Admin invites staff, who get exactly the college and permissions of the invitation', async () => {
    const { collegeId } = await campus();
    const email = `${randomUUID()}@example.com`;
    const { status, body: { link } } = await invite(boss, { email: email.toUpperCase(), collegeId, permissions: ['students.approve'] });
    expect(status).toBe(201);
    const token = tokenOf(link);
    const [saved] = await db.select().from(invitation).where(eq(invitation.email, email));
    expect(JSON.stringify(saved)).not.toContain(token);
    expect((await open(token)).body).toMatchObject({ email, role: 'staff', hasAccount: false });
    expect((await listInvitations(db)).filter((row) => row.email === email)).toMatchObject([{ permissions: ['students.approve'], expired: false }]);

    const who = await register(email, token);
    const reply = await accept(who, token);
    expect(reply).toMatchObject({ status: 200, body: { role: 'staff' } });
    expect(await loadActor(db, who.headers())).toMatchObject({ role: 'staff', collegeId, permissions: ['students.approve'] });
    expect(await lastAudit()).toMatchObject({ action: 'invitation.accept', collegeId });
    // Used up.
    expect((await accept(browser(), token)).code).toBe('INVITATION_INVALID');
    expect((await open(token)).status).toBe(410);
  });

  it('a password account needs the secret link and the invited email', async () => {
    const { collegeId } = await campus();
    const email = `${randomUUID()}@example.com`;
    const token = tokenOf((await invite(boss, { email, collegeId })).body.link);
    const account = { name: 'New Staff', email, password };
    const signUp = async (more) => (await act(browser(), 'sign-up', { ...account, ...more })).code;
    expect(await signUp()).toBe('LOGIN_REFUSED');
    expect(await signUp({ email: `${randomUUID()}@example.com`, token })).toBe('LOGIN_REFUSED');
    expect(await signUp({ token: 'x'.repeat(43) })).toBe('INVITATION_INVALID');
    expect((await act(browser(), 'sign-up', { ...account, email: email.toUpperCase(), token })).status).toBe(200);
  });

  it('the first Super Admin comes from the script, and staff always need a college', async () => {
    const email = `${randomUUID()}@example.com`;
    // What scripts/invite-super-admin.js does.
    const { link } = await createInvitation(db, { actor: null, input: parseInvitation({ name: 'First', email, role: 'super_admin' }) });
    expect(await lastAudit()).toMatchObject({ action: 'invitation.create', actorUserId: null, details: { role: 'super_admin' } });
    const who = await register(email, tokenOf(link));
    expect((await accept(who, tokenOf(link))).body).toEqual({ role: 'super_admin' });
    const collegeId = await addCollege(db);
    expect((await invite(who, { collegeId })).status).toBe(201);
    for (const missing of [{}, { collegeId, permissions: undefined }]) expect((await invite(who, missing)).status).toBe(400);
  });

  it('is worth nothing without the confirmed email and its password', async () => {
    const collegeId = await addCollege(db);
    const email = `${randomUUID()}@example.com`;
    const token = tokenOf((await invite(boss, { email, collegeId })).body.link);
    expect((await accept(browser(), token)).code).toBe('WRONG_PASSWORD');
    await act(browser(), 'sign-up', { name: 'New Person', email, password, token });
    expect((await accept(browser(), token)).code).toBe('EMAIL_NOT_VERIFIED');
    // Someone else with an account of their own cannot use the link either.
    const stranger = await person({ role: null });
    expect((await accept(stranger, token, 'password of a stranger')).code).toBe('WRONG_PASSWORD');
    expect(await stranger.actor()).toMatchObject({ role: null });
  });

  it('is safe when someone else registered the invited email first', async () => {
    const collegeId = await addCollege(db);
    const email = `${randomUUID()}@example.com`;
    await neon.direct('sign-up/email', { name: 'Attacker', email, password: 'password of the attacker' });
    const token = tokenOf((await invite(boss, { email, collegeId, permissions: ['students.view'] })).body.link);
    // The invited person registers "again" and confirms the email with a code that only they receive.
    const invited = await register(email, token);
    await act(invited, 'send-code', { email });
    await act(invited, 'verify-email', { email, code: neon.codeFor(email) });
    // The account still has the first password, so the role is not given.
    expect((await accept(invited, token)).code).toBe('WRONG_PASSWORD');
    await act(invited, 'request-reset', { email });
    await act(invited, 'reset-password', { email, code: neon.codeFor(email), password });
    expect((await accept(invited, token)).status).toBe(200);
    expect((await act(browser(), 'sign-in', { email, password: 'password of the attacker' })).code).toBe('INVALID_EMAIL_OR_PASSWORD');
  });

  it('ends when it is withdrawn, replaced, too old, or the college is suspended', async () => {
    const collegeId = await addCollege(db);
    const email = `${randomUUID()}@example.com`;
    const make = async () => (await invite(boss, { email, collegeId })).body;
    const [first, second] = [await make(), await make()];
    expect((await open(tokenOf(first.link))).status).toBe(410);
    expect((await open(tokenOf(second.link))).status).toBe(200);
    expect((await boss.send(invitationRoute.DELETE, { method: 'DELETE', params: { id: second.id } })).status).toBe(200);
    expect((await open(tokenOf(second.link))).status).toBe(410);
    const third = await make();
    await db.update(invitation).set({ expiresAt: sql`now()` }).where(eq(invitation.id, third.id));
    expect((await open(tokenOf(third.link))).status).toBe(410);
    const fourth = await make();
    await patch(boss, collegeRoute, collegeId, { status: 'suspended' });
    expect((await open(tokenOf(fourth.link))).status).toBe(410);
    expect((await open('x')).status).toBe(400);
  });

  it('never changes an existing DevTrack account, and an invited person cannot become a student by accident', async () => {
    const { collegeId, student } = await campus();
    const { email } = await student.actor();
    expect((await invite(boss, { email, collegeId })).code).toBe('CONFLICT');
    const newcomer = await person({ role: null });
    await invite(boss, { email: (await newcomer.actor()).email, collegeId });
    expect((await save(newcomer, { unlistedCollegeName: 'My College', acceptedVersion: TERMS_VERSION })).code).toBe('CONFLICT');
    expect(await profileOf(newcomer.userId)).toBeUndefined();
  });

  it('two people cannot use one link at the same time', async () => {
    const collegeId = await addCollege(db);
    const email = `${randomUUID()}@example.com`;
    const token = tokenOf((await invite(boss, { email, collegeId })).body.link);
    await register(email, token);
    const replies = await Promise.all([accept(browser(), token), accept(browser(), token)]);
    expect(replies.map((r) => r.status).sort()).toEqual([200, 410]);
  });
});
