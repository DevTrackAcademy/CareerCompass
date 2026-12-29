/**
 * Database and surveys against the REAL Neon, with students who log in through the real Neon Auth, on the branch in
 * .env.local:
 *
 *   npm run build && npm run test:e2e:survey        with port 3000 free
 *
 * It starts and stops the application itself, because some checks need other settings. auth.mjs checks logins, roles
 * and colleges. What protects the project, and what is left behind: see live.mjs. Whatever cannot be deleted afterwards
 * (a release) or would touch other people's surveys (the clean-up of old answers) runs in a transaction that is undone.
 * One check cuts all database connections of our own database user on "dev", so do not run it while others use "dev".
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { and, asc, eq, sql } from 'drizzle-orm';
import { DEFAULT_COOLDOWN_DAYS } from '../../src/lib/cooldown.js';
import { INSTITUTIONS } from '../../src/lib/institutions.js';
import { AccessDenied, readAnswersAsAdmin } from '../../src/server/admin/answer-access.js';
import { readCooldownDays } from '../../src/server/assessment/cooldown.js';
import { createEngine, FINAL_BANK } from '../../src/server/assessment/engine.js';
import { ensureRelease, expireAttempts, finishEarly, moveAttempt, purgeDiscardedAnswers, saveAnswer, startAttempt, supersedeAttempt } from '../../src/server/assessment/store.js';
import { connect } from '../../src/server/db/client.js';
import { assessmentAnswer, assessmentAttempt, assessmentException, assessmentRelease, assessmentResult, auditLog, college, feedback, neonUser, studentConsent, studentProfile, userProfile } from '../../src/server/db/schema/index.js';
import { currentNotice, NOTICES, TERMS_VERSION } from '../../src/server/people/consent.js';
import { createInvitation } from '../../src/server/people/invitations.js';
import { changeCooldown, grantException, revokeException } from '../../src/server/people/people.js';
import { parseInvitation } from '../../src/server/people/requests.js';
import { addRelease, begin, createDatabase, databaseError, DAY, day, RESULT } from '../app/helpers.js';
import { accept, check, db, DETAILS, finish, logInWithCode, newCollegeName, newPerson, ok, SITE, where } from './live.mjs';

/** A survey that is not completed takes no feedback: neither the API nor the page, and nothing is saved. */
async function takesNoFeedback(who, attemptId, status, code, title) {
  for (const body of [{ responseType: 'aligned', suggestedRoles: [] }, { responseType: 'general_preference', suggestedRoles: ['Teacher'] }]) {
    const refused = await who.api('PUT', `/attempts/${attemptId}/feedback`, { preferredCareerIds: [], ...body });
    assert.deepEqual([refused.status, refused.code], [status, code]);
  }
  const page = await who.page(`/feedback/${attemptId}`);
  assert(page.includes(title) && !/feel right|Suggest another career role|curious to explore/.test(page), title);
  assert.deepEqual(await db.select().from(feedback).where(eq(feedback.attemptId, attemptId)), []);
}

// A second pool, so that simultaneous requests really use different database connections.
const two = connect();

let server;
async function startApp(changes = {}) {
  assert(await fetch(SITE).then(() => false, () => true), `something already uses ${SITE}`);
  server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', 'localhost', '-p', new URL(SITE).port], { stdio: 'ignore', env: { ...process.env, ASSESSMENT_MODE: 'demonstration', ASSESSMENT_REGISTRATION: '', ...changes } });
  for (let i = 0; i < 60; i++) {
    const response = await fetch(SITE).catch(() => undefined);
    if (response) return response;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('the application did not start; run "npm run build" first');
}
async function stopApp() {
  if (process.platform === 'win32') execFileSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else server.kill();
  for (let i = 0; i < 40 && await fetch(SITE).then(() => true, () => false); i++) await new Promise((resolve) => setTimeout(resolve, 100));
}

/** Runs `work` in a transaction and always undoes it. */
async function undone(work) {
  const stop = new Error('undo');
  await db.transaction(async (tx) => { await work(tx); throw stop; }).catch((error) => { if (error !== stop) throw error; });
}

const CATALOG = {
  columns: sql`select table_name || '.' || column_name || ' ' || data_type || ' ' || is_nullable || ' ' || coalesce(column_default, '') as x from information_schema.columns where table_schema = 'public' order by 1`,
  constraints: sql`select conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) as x from pg_constraint where connamespace = 'public'::regnamespace and contype in ('p', 'u', 'f', 'c') order by 1`,
  indexes: sql`select indexdef as x from pg_indexes where schemaname = 'public' order by 1`,
  triggers: sql`select tgrelid::regclass || ' ' || tgname || ' ' || pg_get_triggerdef(t.oid) as x from pg_trigger t join pg_class c on c.oid = tgrelid where not tgisinternal and c.relnamespace = 'public'::regnamespace order by 1`,
  functions: sql`select proname || ' ' || prosrc || ' ' || coalesce(array_to_string(proconfig, ','), '') as x from pg_proc where pronamespace = 'public'::regnamespace order by 1`,
};

const answers = (d, attemptId) => d.select().from(assessmentAnswer).where(eq(assessmentAnswer.attemptId, attemptId)).orderBy(assessmentAnswer.position);
const read = async (d, attemptId) => (await d.select().from(assessmentAttempt).where(eq(assessmentAttempt.id, attemptId)))[0];
/** Makes it look as if this survey had ended as long ago as the student has to wait for the next one. */
const waitIsOver = async (attemptId) => db.update(assessmentAttempt).set({ closedAt: new Date(Date.now() - (await readCooldownDays(db)) * DAY) }).where(eq(assessmentAttempt.id, attemptId));
const all = (list, value) => list.map(() => value);
/** A text the way React writes it into a page. */
const inHtml = (text) => text.replace(/["&'<>]/g, (c) => ({ '"': '&quot;', '&': '&amp;', "'": '&#x27;', '<': '&lt;', '>': '&gt;' })[c]);
// Someone who enjoys a few kinds of work and not the others.
const pick = (question) => ({ position: question.position, itemId: question.itemId, status: 'answered', value: question.options.at(/_(ui_frontend|visual_interaction_design|mobile_apps)_/.test(question.itemId) ? -1 : 0).value });

/** Every text of 25 characters or more in the question bank, and every question ID. None may be in a saved result. */
const { questions } = FINAL_BANK.questions;
const bankTexts = questions.map(({ id }) => id);
JSON.stringify(questions, (_, value) => {
  if (typeof value === 'string' && value.length >= 25) bankTexts.push(value);
  return value;
});
const withoutQuestions = (record) => assert.deepEqual(bankTexts.filter((text) => JSON.stringify(record).includes(JSON.stringify(text).slice(1, -1))), []);

const OLD_VERSION = 'draft-2026-12-27';
/**
 * A new student with a finished profile, who talks to the application over HTTP only. With `old` the profile is written
 * to the database as it was before the consent notice changed. With `profile: false` there is none yet.
 */
async function student({ old = false, profile = true } = {}) {
  const who = await newPerson();
  await logInWithCode(who);
  const [{ id }] = await db.select({ id: neonUser.id }).from(neonUser).where(eq(neonUser.email, who.email));
  if (old) {
    const { course, department, yearOfStudy, graduationYear } = DETAILS;
    await db.transaction(async (tx) => {
      await tx.insert(userProfile).values({ userId: id, role: 'student' });
      await tx.insert(studentProfile).values({ userId: id, phoneNumber: who.phone, course, department, yearOfStudy, graduationYear, unlistedCollegeName: 'Dummy College' });
      await tx.insert(studentConsent).values({ userId: id, termsVersion: OLD_VERSION, acceptedAt: new Date('2026-12-27T12:00:00Z') });
    });
  } else if (profile) ok(await who.send('PUT', '/api/profile', { ...DETAILS, phoneNumber: who.phone, unlistedCollegeName: 'Dummy College' }));
  return {
    ...who, id,
    api: (method, path, body) => who.send(method, `/api${path}`, body),
    start: async () => ok(await who.send('POST', '/api/assessment', { acknowledged: true })),
    page: async (path) => (await who.open(path)).text,
  };
}

try {
  assert(await check('the production build starts and serves a page', async () => {
    const response = await startApp();
    assert.equal(response.status, 200);
    assert.match(await response.text(), /DevTrack Academy/);
  }));

  let boss;
  let people;
  let returning;
  let unfinished;
  const invited = await newPerson();
  assert(await check('fifteen students and a Super Admin register, confirm their email and log in', async () => {
    boss = await newPerson();
    const { link } = await createInvitation(db, { actor: null, input: parseInvitation({ role: 'super_admin', name: 'Dummy Super Admin', email: boss.email }) });
    [people, returning, unfinished] = await Promise.all([Promise.all(Array.from({ length: 13 }, () => student())), student({ old: true }), student({ profile: false }), accept(boss, link)]);
    [{ id: boss.id }] = await db.select({ id: neonUser.id }).from(neonUser).where(eq(neonUser.email, boss.email));
  }));
  const [answering, finishing, trying, journey, other, busy, early, late, waiting, changing, ...closing] = people;

  // The release that the application itself uses. Attempts below that are made without the application hold invented answers.
  const engine = createEngine('demonstration');
  const { release } = engine;
  const releaseId = await ensureRelease(db, release);
  const attempt = async (d, who) => ({ attemptId: (await begin(d, who.id, releaseId)).attempt.id, userId: who.id, releaseId });
  const save = (d, ref, position, more = {}) => saveAnswer(d, { ...ref, position, answer: { itemId: `q${position}`, status: 'answered', category: 3 }, status: 'in_progress', now: day(0), ...more });
  let done;

  await Promise.all([
    // --- The database -------------------------------------------------------------------------------------------------
    check('schema: identical to the locally tested migrations', async () => {
      const local = await createDatabase();
      const counts = [];
      for (const [name, query] of Object.entries(CATALOG)) {
        const real = (await db.execute(query)).rows.map((r) => r.x);
        assert.deepEqual(real, (await local.db.execute(query)).rows.map((r) => r.x), name);
        counts.push(`${real.length} ${name}`);
      }
      await local.client.close();
      const { rows: [{ applied }] } = await db.execute(sql`select count(*)::int as applied from drizzle.__drizzle_migrations`);
      const { entries } = JSON.parse(readFileSync('migrations/meta/_journal.json', 'utf8'));
      assert.equal(applied, entries.length);
      return `${applied} migrations, ${counts.join(', ')}`;
    }),
    check('transaction: commit is visible elsewhere, rollback leaves nothing', async () => {
      const [kept, dropped] = [newCollegeName(), newCollegeName()];
      const seen = async (name) => (await two.db.select({ id: college.id }).from(college).where(eq(college.name, name))).length;
      const pid = async (d) => (await d.execute(sql`select pg_backend_pid() as pid`)).rows[0].pid;
      // One inside the other: the connection pool may run two short transactions one after the other on one connection.
      await db.transaction(async (tx) => assert.notEqual(await pid(tx), await two.db.transaction(pid)));
      try {
        await db.transaction((tx) => tx.insert(college).values({ name: kept, city: 'Pune' }));
        await undone((tx) => tx.insert(college).values({ name: dropped, city: 'Pune' }));
        assert.deepEqual([await seen(kept), await seen(dropped)], [1, 0]);
      } finally {
        await db.delete(college).where(eq(college.name, kept));
      }
    }),
    check('8 different answers at once for one position, 5 rounds', async () => {
      const ref = await attempt(db, answering);
      for (let position = 0; position < 5; position++) {
        const saved = await Promise.all(Array.from({ length: 8 }, (_, i) => save(i % 2 ? db : two.db, ref, position, { answer: { itemId: `q${position}-${i}`, status: 'answered', category: 1 + (i % 5) } })));
        assert.equal(saved.filter(Boolean).length, 1);
      }
      assert.deepEqual([(await read(db, ref.attemptId)).answerCount, (await answers(db, ref.attemptId)).length], [5, 5]);
      return '40 requests, 5 saved';
    }),
    check('8 identical final answers save one result; 6 starts at once are refused 1 ms before the wait is over, and then create one attempt; an exception is used, revoked or expired, never two of them', async () => {
      const ref = await attempt(db, finishing);
      const saved = await Promise.all(Array.from({ length: 8 }, (_, i) => save(i % 2 ? db : two.db, ref, 0, { status: 'completed', result: RESULT })));
      assert.equal(saved.filter(Boolean).length, 1);
      assert.equal((await db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, ref.attemptId))).length, 1);
      assert.equal((await read(db, ref.attemptId)).status, 'completed');
      const days = await readCooldownDays(db);
      const startsAt = (now) => Promise.all(Array.from({ length: 6 }, (_, i) => begin(i % 2 ? db : two.db, finishing.id, releaseId, now)));
      assert.deepEqual(await startsAt(new Date(day(days).getTime() - 1)), Array(6).fill({ created: false, waitUntil: day(days) }));
      const starts = await startsAt(day(days));
      assert.equal(starts.filter((s) => s.created).length, 1);
      assert.equal(new Set(starts.map((s) => s.attempt.id)).size, 1);

      // The student starts at the same moment as a Super Admin takes the exception back, on two connections.
      const [actor, userId] = [{ userId: boss.id }, finishing.id];
      let { attempt: current } = starts[0];
      const winners = [];
      for (let round = 0; round < 8; round++) {
        if (current) assert(await finishEarly(db, { attemptId: current.id, userId, releaseId, answerCount: 0, result: RESULT, now: day(days) }));
        const grants = await Promise.allSettled([db, two.db, db].map((d) => grantException(d, { actor, userId, input: { reason: 'Dummy reason' } })));
        assert.deepEqual(grants.map(({ status }) => status).sort(), ['fulfilled', 'rejected', 'rejected'], 'one exception at a time');
        const exceptionId = grants.find(({ value }) => value).value.id;
        const later = (ms, work) => new Promise((resolve) => setTimeout(resolve, ms)).then(work);
        const [start, revoked] = await Promise.all([
          begin(db, userId, releaseId, day(days)),
          // Later in every round, so that both of them win some.
          later(100 * round, () => revokeException(two.db, { actor, exceptionId }).then(() => true, (error) => (assert.equal(error.code, 'CONFLICT'), false))),
        ]);
        assert.equal(start.created, !revoked, 'exactly one of the two may succeed');
        const [saved] = await two.db.select().from(assessmentException).where(eq(assessmentException.id, exceptionId));
        assert.deepEqual([saved.attemptId, saved.revokedAt !== null], [start.attempt?.id ?? null, revoked]);
        winners.push(revoked ? 'revoked' : 'used');
        current = start.attempt;
      }

      // The wait ends with an unused exception: 6 starts at once need none, end it once, and the next wait applies in full.
      if (current) assert(await finishEarly(db, { attemptId: current.id, userId, releaseId, answerCount: 0, result: RESULT, now: day(days) }));
      const { id: unused } = await grantException(db, { actor, userId, input: { reason: 'Dummy reason' } });
      const free = await startsAt(day(2 * days));
      assert.equal(free.filter((s) => s.created).length, 1);
      const [expired] = await two.db.select().from(assessmentException).where(eq(assessmentException.id, unused));
      assert.deepEqual([expired.attemptId, expired.revokedAt], [null, day(2 * days)]);
      const log = await db.select().from(auditLog).where(and(eq(auditLog.targetUserId, userId), sql`${auditLog.details} ->> 'exceptionId' = ${unused}`)).orderBy(asc(auditLog.id));
      assert.deepEqual(log.map(({ action, actorUserId, details }) => [action, actorUserId, details.expired ?? false]), [['exception.grant', boss.id, false], ['exception.revoke', null, true]]);
      assert(await finishEarly(db, { attemptId: free[0].attempt.id, userId, releaseId, answerCount: 0, result: RESULT, now: day(2 * days) }));
      assert.deepEqual(await startsAt(new Date(day(3 * days).getTime() - 1)), Array(6).fill({ created: false, waitUntil: day(3 * days) }));
      return winners.join(' ');
    }),
    check('a failed answer changes nothing; the clean-up removes only old, unfinished answers; a release never changes', async () => {
      const ref = await attempt(db, trying);
      await save(db, ref, 0);
      assert.match(await databaseError(save(db, ref, 1, { answer: { itemId: 'q0', status: 'skipped' } })), /assessment_answer_item_unique/);
      assert.deepEqual([(await read(db, ref.attemptId)).answerCount, (await answers(db, ref.attemptId)).length], [1, 1]);
      const refused = async (tx, work, message) => assert.match(await databaseError(tx.transaction(work)), message);
      await undone(async (tx) => {
        await expireAttempts(tx, { now: day(45), userId: trying.id });
        const { status, closedAt } = await read(tx, ref.attemptId);
        assert.deepEqual([status, closedAt], ['expired', day(30)]);
        // An expired survey asks for no wait.
        const finished = await attempt(tx, trying);
        await save(tx, finished, 0);
        assert(await finishEarly(tx, { ...finished, answerCount: 1, result: RESULT, now: day(1) }));
        await purgeDiscardedAnswers(tx, { now: day(59) });
        assert.equal((await answers(tx, ref.attemptId)).length, 1);
        await purgeDiscardedAnswers(tx, { now: day(60) });
        assert.deepEqual([(await answers(tx, ref.attemptId)).length, (await answers(tx, finished.attemptId)).length], [0, 1]);
        await refused(tx, (t) => t.delete(assessmentResult).where(eq(assessmentResult.attemptId, finished.attemptId)), /cannot be deleted/);
      });
      await undone(async (tx) => {
        const mine = eq(assessmentRelease.id, releaseId);
        await refused(tx, (t) => t.update(assessmentRelease).set({ bankVersion: 'other' }).where(mine), /cannot be changed/);
        await refused(tx, (t) => t.delete(assessmentRelease).where(mine), /cannot be changed/);
        // A new release: the wording that the student saw is kept, and an incompatible release is refused.
        const newer = (changes) => addRelease(tx, { ...release, fingerprint: randomUUID(), ...changes });
        const yes = async () => true;
        assert.equal(await moveAttempt(tx, { ...ref, releaseId: await newer({ compatibilityKey: 'other' }), verifyReplay: yes }), 'incompatible');
        const next = await newer();
        assert.equal(await moveAttempt(tx, { ...ref, releaseId: next, verifyReplay: yes }), 'moved');
        assert.equal(await save(tx, ref, 1), false);
        assert.equal(await save(tx, { ...ref, releaseId: next }, 1), true);
        assert.deepEqual((await answers(tx, ref.attemptId)).map((a) => a.releaseId), [releaseId, next]);
      });
      assert.equal((await read(db, ref.attemptId)).status, 'in_progress', 'everything was undone');
    }),

    check('a new consent notice: survey in progress and results go on, a new survey waits for it, the old record stays', async () => {
      const who = returning;
      const begin = async (d, termsVersion) => (await startAttempt(d, { userId: who.id, releaseId, termsVersion, attempt: engine.newSession({ acknowledged: true }) })).attempt.id;
      // Begun before the notice changed.
      const attemptId = await begin(db, OLD_VERSION);
      assert.equal((await who.start()).attemptId, attemptId);
      let { session } = ok(await who.api('GET', '/assessment')).activeAttempt;
      ({ session } = ok(await who.api('POST', `/attempts/${attemptId}/answers`, pick(session.question))));
      assert.equal(ok(await who.api('POST', `/attempts/${attemptId}/finish`, {})).state, 'stopped_early');
      const result = async () => { assert.equal(ok(await who.api('GET', `/attempts/${attemptId}/result`)).ended, 'stopped_early'); assert.equal(await where(who, `/results/${attemptId}`), 200); };
      await result();
      await waitIsOver(attemptId);

      const refused = async (body) => { const { status, code } = await who.api('POST', '/assessment', body); return `${status} ${code}`; };
      // In all, this check stays below the 10 starts that one person has in a minute.
      const starts = await Promise.all([...Array.from({ length: 3 }, () => ({ acknowledged: true })), { acknowledged: true, consentVersion: TERMS_VERSION }].map(refused));
      assert.deepEqual(starts, all(starts, '403 CONSENT_REQUIRED'));
      for (const extra of [{ termsVersion: TERMS_VERSION }, { accepted: true }, { userId: other.id }]) assert.match(await refused({ acknowledged: true, ...extra }), /^400/);
      for (const version of [OLD_VERSION, 'draft-2099-01-01']) assert.equal((await who.api('POST', '/consent', { version })).status, 409);
      for (const body of [{}, { version: TERMS_VERSION, userId: other.id }, { version: TERMS_VERSION, acceptedAt: '2020-01-01' }]) assert.equal((await who.api('POST', '/consent', body)).status, 400);
      assert.equal((await boss.send('POST', '/api/consent', { version: TERMS_VERSION })).status, 404);
      assert.equal((await who.send('POST', '/api/consent', { version: TERMS_VERSION }, { origin: 'https://other.example' })).code, 'FORBIDDEN_ORIGIN');
      assert.match(await databaseError(begin(two.db, TERMS_VERSION)), /assessment_attempt_consent_fk/);
      const intro = await who.page('/survey/intro');
      assert(intro.includes(currentNotice().text) && !intro.includes(NOTICES[OLD_VERSION]) && !intro.includes('Start My Journey'));

      const consents = () => db.select({ version: studentConsent.termsVersion, at: studentConsent.acceptedAt }).from(studentConsent).where(eq(studentConsent.userId, who.id)).orderBy(asc(studentConsent.acceptedAt));
      const before = await consents();
      assert.deepEqual(before.map(({ version }) => version), [OLD_VERSION]);
      ok(await who.api('POST', '/consent', { version: TERMS_VERSION }));
      const after = await consents();
      ok(await who.api('POST', '/consent', { version: TERMS_VERSION }));
      assert.deepEqual([after.length, after[0], await consents()], [2, before[0], after]);
      const mine = eq(studentConsent.userId, who.id);
      for (const work of [db.update(studentConsent).set({ acceptedAt: day(0) }).where(mine), db.delete(studentConsent).where(mine)]) assert.match(await databaseError(work), /student_consent rows cannot be changed/);
      assert((await who.page('/survey/intro')).includes('Start My Journey'));
      const { attemptId: next } = await who.start();
      assert.deepEqual([(await read(db, attemptId)).termsVersion, (await read(db, next)).termsVersion], [OLD_VERSION, TERMS_VERSION]);
      await result();
      return '4 starts at once refused, 2 records kept';
    }),

    // --- Surveys over HTTP --------------------------------------------------------------------------------------------
    check('survey: start, answer, log out, log in, resume, complete, result, feedback, history', async () => {
      const who = journey;
      const { attemptId, session: first } = await who.start();
      let session = first;
      const path = `/attempts/${attemptId}/answers`;
      for (let i = 0; i < 4; i++) ({ session } = ok(await who.api('POST', path, pick(session.question))));
      ({ session } = ok(await who.api('POST', path, { position: 4, itemId: session.question.itemId, status: 'skipped' })));
      ok(await who.act('sign-out'));
      assert.equal((await who.api('GET', `/attempts/${attemptId}`)).status, 401);
      await logInWithCode(who);
      const resumed = ok(await who.api('GET', '/assessment')).activeAttempt;
      assert.deepEqual([resumed.attemptId, resumed.session.question], [attemptId, session.question]);
      assert((await who.page(`/survey/${attemptId}`)).includes(`>${inHtml(session.question.text)}<`));
      await takesNoFeedback(who, attemptId, 409, 'RESULT_NOT_READY', 'Your results are not ready yet');
      const times = [];
      while (session.question) {
        const start = performance.now();
        ({ session } = ok(await who.api('POST', path, pick(session.question))));
        times.push(performance.now() - start);
      }
      assert.equal(session.state, 'completed');
      const rows = await answers(db, attemptId);
      assert.deepEqual(rows.map((row) => row.position), Array.from({ length: session.answered }, (_, i) => i));
      const result = ok(await who.api('GET', `/attempts/${attemptId}/result`));
      assert.equal(result.groups.flatMap((group) => group.careers).length, 16);
      const [saved] = await two.db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId));
      const { stageInsights, ...savedResult } = saved.result;
      const { learning, experience, ...rest } = result;
      assert.deepEqual([savedResult, learning.length, experience.length], [rest, 2, 1]);
      withoutQuestions(saved.result);
      assert.deepEqual(Object.keys(stageInsights.byStage).slice(0, 3), ['1', '2', '3']);
      await assert.rejects(two.db.update(assessmentResult).set({ result }).where(eq(assessmentResult.attemptId, attemptId)), 'the saved insights cannot be changed');
      assert(saved.leadingCareerIds.length > 0);
      const page = await who.page(`/results/${attemptId}`);
      assert(page.includes('What your answers point to today') && /Test version — questions and results are not final(<!-- -->)?\.<\/strong>/.test(page), 'the draft warning stands beside the result, not only at the top of the page');
      // Several career roles, none of them longer than 25 characters, and no free text. The result does not change.
      const give = (body) => who.api('PUT', `/attempts/${attemptId}/feedback`, { responseType: 'different', preferredCareerIds: [], suggestedRoles: [], ...body });
      const roles = ['Data Analyst', 'Wildlife Film Maker', 'x'.repeat(25)];
      assert.deepEqual(ok(await give({ suggestedRoles: roles })).suggestedRoles, roles);
      for (const body of [{ suggestedRoles: ['x'.repeat(26)] }, { suggestedRoles: roles, notes: 'Free text' }]) assert.equal((await give(body)).status, 400);
      const [given] = await two.db.select().from(feedback).where(eq(feedback.attemptId, attemptId));
      assert.deepEqual([given.responseType, given.suggestedRoles], ['different', roles]);
      assert.deepEqual(ok(await who.api('GET', `/attempts/${attemptId}/result`)), result);
      assert.deepEqual((await two.db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId)))[0], saved);
      ok(await give({ responseType: 'aligned' }));
      assert.deepEqual(ok(await who.api('GET', '/attempts')).attempts.map((a) => [a.attemptId, a.status, a.feedbackType]), [[attemptId, 'completed', 'aligned']]);
      assert((await who.page('/history')).includes('Confirmed Directions'));
      done = { attemptId, result };
      return `${rows.length} answers, median ${Math.round(times.sort((x, y) => x - y)[times.length >> 1])} ms each`;
    }),
    check('simultaneous requests: one start, one answer', async () => {
      const starts = await Promise.all(Array.from({ length: 5 }, () => busy.start()));
      assert.equal(new Set(starts.map((s) => s.attemptId)).size, 1);
      const [{ attemptId, session }] = starts;
      const path = `/attempts/${attemptId}/answers`;
      const same = await Promise.all(Array.from({ length: 8 }, () => busy.api('POST', path, pick(session.question))));
      assert.deepEqual(same.map((r) => r.status), all(same, 200));
      assert.equal(same.filter((r) => !r.json.duplicate).length, 1);
      const { question } = same[0].json.session;
      const mixed = await Promise.all(question.options.map(({ value }) => busy.api('POST', path, { ...pick(question), value })));
      assert.deepEqual(mixed.map((r) => r.status).sort(), [200, ...all(mixed, 409).slice(1)]);
      assert.equal((await answers(db, attemptId)).length, 2);
      ok(await busy.api('POST', `/attempts/${attemptId}/finish`, {}));
    }),
    check('going back: an earlier answer changes once, answers are lost only after a question, a completed stage and a finished survey stay as they are', async () => {
      const who = changing;
      let { attemptId, session } = await who.start();
      const path = `/attempts/${attemptId}/answers`;
      const load = () => two.db.query.assessmentAttempt.findFirst({ where: eq(assessmentAttempt.id, attemptId), with: { answers: { orderBy: assessmentAnswer.position } } });
      const next = async () => ({ session } = ok(await who.api('POST', path, pick(session.question))));
      const asked = async (change) => ok(await who.api('PUT', path, change));
      const another = ({ question, answer }) => ({ position: question.position, itemId: question.itemId, status: 'answered', value: question.options.find(({ value }) => value !== answer.value).value });
      /** The saved answers are a survey that the engine could have led, and the application is at the same question. */
      const valid = async () => {
        const saved = await load();
        assert.deepEqual([saved.answerCount, saved.answers.map(({ position }) => position)], [saved.answers.length, saved.answers.map((_, i) => i)]);
        assert.deepEqual(ok(await who.api('GET', `/attempts/${attemptId}`)).question, JSON.parse(JSON.stringify(engine.view(saved).question)));
        return saved;
      };
      // Skip once, go back, answer it: 6 equal requests at once are one change.
      ({ session } = ok(await who.api('POST', path, { position: 0, itemId: session.question.itemId, status: 'skipped' })));
      for (let i = 0; i < 3; i++) await next();
      const { earlier } = ok(await who.api('GET', `/attempts/${attemptId}?position=0`));
      assert.deepEqual([earlier.answer, earlier.canChange], [{ status: 'skipped' }, true]);
      const before = await load();
      const same = await Promise.all(Array.from({ length: 6 }, () => asked(another(earlier))));
      assert.deepEqual(same.map(({ saved }) => saved), all(same, true));
      assert.deepEqual((await valid()).answers.slice(1), before.answers.slice(1));
      // Two different changes and the next answer, all at once.
      for (const position of [1, 2]) {
        const one = ok(await who.api('GET', `/attempts/${attemptId}?position=${position}`)).earlier;
        const values = one.question.options.map(({ value }) => ({ ...another(one), value }));
        await Promise.all([asked(values[2]), asked(values[3]), who.api('POST', path, pick(session.question))]);
        session = ok(await who.api('GET', `/attempts/${attemptId}`));
        await valid();
      }
      while (session.question.stage < 2) await next();
      const insight = await who.page(`/survey/${attemptId}/insights/1`);
      const locked = await who.api('PUT', path, { ...another(earlier), value: '5', removes: 1 });
      assert.deepEqual([locked.status, locked.json.error.code], [409, 'ANSWER_LOCKED']);
      // On to an answer that later questions depend on.
      let costly;
      while (session.question?.stage < 6 && !costly) {
        await next();
        const saved = session.question?.stage > 2 && session.question.stage < 6 ? await load() : null;
        for (let position = (saved?.answers.length ?? 0) - 1; position >= 0 && !costly; position--) {
          const { question, answer, canChange } = engine.earlierQuestion(saved, position);
          if (!canChange) break;
          for (const { value } of question.options.filter((option) => option.value !== answer.value)) {
            const change = { position, itemId: question.itemId, status: 'answered', value };
            const { removed } = engine.changeAnswer(saved, change);
            if (removed.length > 0) costly = { change, saved, positions: removed.map((lost) => lost.position) };
          }
        }
      }
      assert(costly, 'this survey had no answer that others depend on');
      const { change, saved, positions } = costly;
      for (const removes of [0, positions.length + 1]) {
        const reply = await asked({ ...change, removes });
        assert.deepEqual([reply.saved, reply.removes.map(({ position }) => position)], [false, positions]);
      }
      assert.deepEqual(await load(), saved, 'nothing is saved before the student agrees');
      ({ session } = await asked({ ...change, removes: positions.length }));
      const changed = await valid();
      assert.equal(changed.answers.length, saved.answers.length - positions.length);
      assert.equal(String(changed.answers[change.position].category), change.value);
      while (session.question) await next();
      assert.equal(session.state, 'completed');
      const end = [await load(), await two.db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId))];
      const own = engine.withAttempt(end[0], (token) => engine.service.getResult(token));
      assert.deepEqual(ok(await who.api('GET', `/attempts/${attemptId}/result`)), JSON.parse(JSON.stringify(own)));
      for (const [method, address, body] of [['PUT', path, change], ['GET', `/attempts/${attemptId}?position=0`]]) assert.equal((await who.api(method, address, body)).json.error.code, 'SESSION_FINISHED');
      assert.match(await databaseError(two.db.delete(assessmentAnswer).where(eq(assessmentAnswer.attemptId, attemptId))), /cannot be deleted/);
      assert.deepEqual([await load(), await two.db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId))], end);
      const heading = (html) => html.match(/<h1[^>]*>.*?<\/h1>/)[0];
      assert.equal(heading(await who.page(`/survey/${attemptId}/insights/1`)), heading(insight));
      return `${positions.length} later ${positions.length === 1 ? 'answer' : 'answers'} lost after a change at question ${change.position + 1}`;
    }),
    check('finish early: the engine reports insufficient evidence', async () => {
      const { attemptId } = await early.start();
      assert.equal(ok(await early.api('POST', `/attempts/${attemptId}/finish`, {})).state, 'stopped_early');
      const result = ok(await early.api('GET', `/attempts/${attemptId}/result`));
      assert.deepEqual([result.ended, result.suggestsDirections, result.groups.map((g) => g.id)], ['stopped_early', false, ['insufficient_evidence']]);
      await takesNoFeedback(early, attemptId, 409, 'SURVEY_NOT_COMPLETED', 'Feedback is only for completed surveys');
    }),
    check('"Finish now" with 3, 2 and 1 closing questions left completes the survey and opens the feedback, and before them neither', async () => {
      /** Answers until `stop` says so, then finishes. */
      const surveyUntil = async (who, stop) => {
        let { attemptId, session } = await who.start();
        while (!stop(session.question)) ({ session } = ok(await who.api('POST', `/attempts/${attemptId}/answers`, pick(session.question))));
        const end = ok(await who.api('POST', `/attempts/${attemptId}/finish`, {}));
        const [{ result: record }] = await two.db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId));
        const [attempt, rows] = [await read(two.db, attemptId), await answers(two.db, attemptId)];
        assert.deepEqual([attempt.status, attempt.answerCount, rows.length], [end.state, end.answered, end.answered]);
        // The same as the engine works out from what was saved.
        const own = engine.withAttempt({ ...attempt, answers: rows }, (token) => engine.service.getResult(token));
        assert.deepEqual(ok(await who.api('GET', `/attempts/${attemptId}/result`)), JSON.parse(JSON.stringify(own)));
        assert.deepEqual(record.stageInsights, JSON.parse(JSON.stringify(engine.allInsights({ seed: attempt.seed, answers: rows }))));
        withoutQuestions(record);
        await assert.rejects(two.db.update(assessmentResult).set({ result: {} }).where(eq(assessmentResult.attemptId, attemptId)));
        return { attemptId, given: session.answered, end, rows, record };
      };
      const latest = async (who) => ok(await who.api('GET', '/attempts')).attempts.find(({ status }) => status === 'completed')?.attemptId;

      const before = await surveyUntil(closing[0], ({ stage }) => stage === 5);
      assert.deepEqual([before.end.state, before.end.answered, before.record.ended, await latest(closing[0])], ['stopped_early', before.given, 'stopped_early', undefined]);
      // Its result puts directions forward, and still takes no feedback.
      assert(before.record.suggestsDirections);
      await takesNoFeedback(closing[0], before.attemptId, 409, 'SURVEY_NOT_COMPLETED', 'Feedback is only for completed surveys');
      const historyBefore = await closing[0].page('/history');
      assert(historyBefore.includes('Finished Early') && !historyBefore.includes('Feedback Pending'));
      await waitIsOver(before.attemptId);
      const numbers = await Promise.all(closing.map(async (who, i) => {
        const left = 3 - i;
        let seen = 0;
        const { attemptId, given, end, rows, record } = await surveyUntil(who, ({ stage }) => stage > 5 && ++seen > 3 - left);
        assert.deepEqual([end.state, end.answered, record.ended], ['completed', given + left, 'completed']);
        assert.deepEqual(rows.slice(given).map(({ status, category, optionId }) => [status, category, optionId]), Array(left).fill(['skipped', null, null]));
        assert(rows.slice(0, given).every(({ status }) => status === 'answered'));
        assert.equal(record.stageInsights.stages.at(-1).status, 'completed');
        assert.equal(await latest(who), attemptId);
        assert.equal(await where(who, `/survey/${attemptId}/insights/5`), 200);
        assert((await who.page(`/feedback/${attemptId}`)).includes('Do these career directions feel right for you?') && (await who.page('/history')).includes('Feedback Pending'));
        ok(await who.api('PUT', `/attempts/${attemptId}/feedback`, { responseType: 'partial', preferredCareerIds: [], suggestedRoles: ['Data Analyst'] }));
        const [stored] = await two.db.select().from(feedback).where(eq(feedback.attemptId, attemptId));
        assert.deepEqual([stored.responseType, stored.suggestedRoles], ['partial', ['Data Analyst']]);
        assert.deepEqual((await two.db.select().from(assessmentResult).where(eq(assessmentResult.attemptId, attemptId)))[0].result, record);
        return end.answered;
      }));
      return `${numbers.join(', ')} questions`;
    }),
    check('waiting time: refused, results stay open, only a Super Admin gives an exception, and 5 starts at once use it once', async () => {
      const who = waiting;
      // A name from the list of institutions is only a line in the profile.
      const { label, name } = INSTITUTIONS.at(-1);
      ok(await who.api('PUT', '/profile', { ...DETAILS, phoneNumber: who.phone, unlistedCollegeName: label }));
      const [{ collegeId, collegeStatus }] = await db.select().from(userProfile).where(eq(userProfile.userId, who.id));
      assert.deepEqual([collegeId, collegeStatus, await db.select().from(college).where(eq(college.name, name))], [null, null, []]);
      assert((await who.page('/profile')).includes(inHtml(label)));

      let { attemptId, session } = await who.start();
      while (session.question.stage === 1) ({ session } = ok(await who.api('POST', `/attempts/${attemptId}/answers`, pick(session.question))));
      ok(await who.api('POST', `/attempts/${attemptId}/finish`, {}));
      const start = async () => { const { status, code } = await who.api('POST', '/assessment', { acknowledged: true }); return `${status} ${code ?? ''}`.trim(); };
      assert.equal(await start(), '409 SURVEY_COOLDOWN');
      const days = await readCooldownDays(db);
      const until = new Date((await read(db, attemptId)).closedAt.getTime() + days * DAY).toISOString();
      const overview = async () => { const { waitUntil, extra, activeAttempt } = ok(await who.api('GET', '/assessment')); return [waitUntil, extra, activeAttempt]; };
      assert.deepEqual(await overview(), [until, false, null]);
      const [dashboard, intro, history] = await Promise.all(['/dashboard', '/survey/intro', '/history'].map(who.page));
      const date = new Date(until).toLocaleString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
      for (const page of [dashboard, intro, history]) assert(page.includes('You can take your next DevTrack assessment on') && page.includes(date), 'the date stands on every page');
      assert(dashboard.includes('Finished early') && dashboard.includes('Stage insights') && !intro.includes('Start My Journey'));
      for (const path of [`/results/${attemptId}`, `/survey/${attemptId}/insights/1`]) assert.equal(await where(who, path), 200, path);

      const reason = 'Dummy reason for one more survey';
      const give = (from, body = { reason }) => from.send('POST', `/api/students/${who.id}/exception`, body);
      assert.deepEqual([(await give(who)).status, (await who.api('PUT', '/cooldown', { days: 0 })).status], [404, 404]);
      for (const body of [{}, { reason: '    ' }, { reason: 'x'.repeat(301) }]) assert.equal((await give(boss, body)).status, 400);
      const given = await Promise.all(Array.from({ length: 4 }, () => give(boss)));
      assert.deepEqual(given.map(({ status }) => status).sort(), [201, 409, 409, 409]);
      const { id } = given.find(({ status }) => status === 201).json;
      const list = await boss.open('/admin/students');
      assert(list.text.includes('Revoke exception') && list.text.includes(reason));
      assert.equal((await who.send('DELETE', `/api/exceptions/${id}`)).status, 404);
      assert.deepEqual(await overview(), [null, true, null]);
      ok(await boss.send('DELETE', `/api/exceptions/${id}`));
      assert.equal((await boss.send('DELETE', `/api/exceptions/${id}`)).status, 409);
      assert.equal(await start(), '409 SURVEY_COOLDOWN');

      ok(await give(boss));
      assert((await who.page('/dashboard')).includes('You may take one extra survey now'));
      const starts = await Promise.all(Array.from({ length: 5 }, () => who.api('POST', '/assessment', { acknowledged: true })));
      assert.deepEqual(starts.map(({ status }) => status).sort(), [200, 200, 200, 200, 201]);
      const [{ json: { attemptId: extra } }] = starts;
      assert.deepEqual((await db.select().from(assessmentException).where(eq(assessmentException.userId, who.id)).orderBy(asc(assessmentException.createdAt))).map((row) => [row.attemptId, row.revokedAt !== null]), [[null, true], [extra, false]]);
      ok(await who.api('POST', `/attempts/${extra}/finish`, {}));
      assert.equal(await start(), '409 SURVEY_COOLDOWN');
      // This one ended before the first stage was completed.
      assert(!(await who.page('/dashboard')).includes('Stage insights'));

      const log = await db.select().from(auditLog).where(eq(auditLog.targetUserId, who.id)).orderBy(asc(auditLog.id));
      assert.deepEqual(log.map(({ action, actorUserId }) => [action, actorUserId === boss.id]), [['exception.grant', true], ['exception.revoke', true], ['exception.grant', true], ['exception.use', false]]);
      assert(!JSON.stringify(log).includes(reason), 'the reason is not in the audit log');

      // Another number of days, undone afterwards, because it would count for everyone on this branch.
      const other = days === 7 ? 8 : 7;
      await undone(async (tx) => {
        await changeCooldown(tx, { actor: { userId: boss.id }, input: { days: other } });
        assert.equal(await readCooldownDays(tx), other);
        // A lower number ends the wait and the unused exception with it. A higher one brings back only the wait.
        const { id: ended } = await tx.update(assessmentAttempt).set({ closedAt: new Date(Date.now() - 5 * DAY) }).where(eq(assessmentAttempt.userId, who.id)).then(() => grantException(tx, { actor: { userId: boss.id }, userId: who.id, input: { reason } }));
        for (const next of [4, 60]) await changeCooldown(tx, { actor: { userId: boss.id }, input: { days: next } });
        const [{ revokedAt }] = await tx.select().from(assessmentException).where(eq(assessmentException.id, ended));
        const { created } = await begin(tx, who.id, releaseId, new Date());
        assert.deepEqual([revokedAt !== null, created], [true, false]);
      });
      assert.equal(await readCooldownDays(db), days);
      return `${days} days${days === DEFAULT_COOLDOWN_DAYS ? '' : ', changed on this branch'}`;
    }),
    check('an expired survey cannot be continued; a new start closes it; neither it nor a closed one takes feedback', async () => {
      const { attemptId: old, session } = await late.start();
      await db.update(assessmentAttempt).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(assessmentAttempt.id, old));
      const refused = await late.api('POST', `/attempts/${old}/answers`, pick(session.question));
      assert.deepEqual([refused.status, refused.code], [410, 'SESSION_EXPIRED']);
      assert((await late.page(`/survey/${old}`)).includes('This survey has expired'));
      await takesNoFeedback(late, old, 410, 'SESSION_EXPIRED', 'This survey has expired');
      const { attemptId: next } = await late.start();
      assert.notEqual(next, old);
      assert.deepEqual(ok(await late.api('GET', '/attempts')).attempts.map((a) => a.status), ['in_progress', 'expired']);
      assert.equal((await read(db, old)).status, 'expired');
      await takesNoFeedback(late, old, 410, 'SESSION_EXPIRED', 'This survey has expired');
      // Closed, as when the questions change during a survey. The history calls it "Replaced".
      assert(await supersedeAttempt(db, { attemptId: next, userId: late.id }));
      await takesNoFeedback(late, next, 409, 'VERSION_CHANGED', 'This survey cannot continue');
      assert(!(await late.page('/history')).includes('Feedback Pending'));
    }),
    check('browser files contain no secrets, server settings or engine content', async () => {
      const files = readdirSync('.next/static', { recursive: true, withFileTypes: true }).filter((file) => file.isFile());
      const text = files.map((file) => readFileSync(`${file.parentPath}/${file.name}`, 'utf8')).join('\n');
      const own = readFileSync('.env.local', 'utf8').split(/\r?\n/).filter((line) => !/^(#|APP_URL=)/.test(line)).map((line) => line.replace(/^[^=]*=/, '').replace(/^["']|["']$/g, '')).filter((value) => value.length > 20);
      assert(own.length >= 3);
      for (const [i, secret] of [...own, 'DATABASE_URL', 'NEON_AUTH_', 'neon.tech', 'neon_auth', 'password-login', 'assessment_release', 'compatibilityKey', 'keyedHigh', 'domainTiers', 'How much would you enjoy'].entries()) assert(!text.includes(secret), `value ${i + 1} was found`);
      return `${files.length} files`;
    }),
  ]);

  // --- One after another: each of these depends on the checks above or disturbs the others -----------------------------
  await check('two students: neither can reach the other over the API or a page', async () => {
    const { attemptId } = done;
    const missing = (await other.api('GET', `/attempts/${randomUUID()}`)).json;
    const tries = [['GET', ''], ['GET', '/answers'], ['POST', '/answers', { position: 0, itemId: 'a', status: 'skipped' }], ['POST', '/finish', {}], ['GET', '/result'], ['PUT', '/feedback', { responseType: 'aligned', preferredCareerIds: [], suggestedRoles: [] }]];
    for (const [method, path, body] of tries) {
      const { status, json } = await other.api(method, `/attempts/${attemptId}${path}`, body);
      assert.deepEqual([status, json], [404, missing], path);
    }
    // The loading page shows nothing by itself; its request for the result is refused above.
    for (const path of [`/survey/${attemptId}`, `/results/${attemptId}`, `/feedback/${attemptId}`, `/complete/${attemptId}`]) assert.equal(await where(other, path), 404, path);
    assert.deepEqual(ok(await other.api('GET', '/attempts')).attempts, []);
    assert.equal((await other.api('POST', '/assessment', { acknowledged: true, userId: journey.id })).status, 400);
  });

  await check('single answers: only a Super Admin, and never without a record', async () => {
    const { attemptId } = done;
    const count = async (d) => (await d.select({ id: auditLog.id }).from(auditLog).where(and(eq(auditLog.attemptId, attemptId), eq(auditLog.action, 'answers.view')))).length;
    const total = (await answers(db, attemptId)).length;
    await assert.rejects(readAnswersAsAdmin(db, { adminUserId: other.id, attemptId }), AccessDenied);
    assert.equal(await count(db), 0);
    assert.equal((await readAnswersAsAdmin(db, { adminUserId: boss.id, attemptId })).length, total);
    assert.equal(await count(db), 1);
    assert.match(await databaseError(db.delete(auditLog).where(eq(auditLog.attemptId, attemptId))), /cannot be changed/);
    await undone(async (tx) => {
      await tx.update(userProfile).set({ status: 'suspended' }).where(eq(userProfile.userId, boss.id));
      await assert.rejects(readAnswersAsAdmin(tx, { adminUserId: boss.id, attemptId }), AccessDenied);
    });
    // The real database refuses the record here.
    await assert.rejects(db.transaction(async (tx) => {
      await tx.execute(sql`alter table audit_log add constraint block_test check (false) not valid`);
      assert.fail(`answers were returned: ${(await readAnswersAsAdmin(tx, { adminUserId: boss.id, attemptId }))?.length}`);
    }), (error) => /block_test/.test(`${error.message} ${error.cause?.message}`));
  });

  await check('database connections cut during a survey: no answer lost or doubled, and the application goes on', async () => {
    await waitIsOver(ok(await busy.api('GET', '/attempts')).attempts[0].attemptId);
    const { attemptId, session: first } = await busy.start();
    let session = first;
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      const sending = busy.api('POST', `/attempts/${attemptId}/answers`, pick(session.question));
      await new Promise((resolve) => setTimeout(resolve, 150 * i));
      await db.execute(sql`select pg_terminate_backend(pid) from pg_stat_activity where datname = current_database() and usename = current_user and pid <> pg_backend_pid()`);
      let r = await sending;
      statuses.push(r.status);
      // What the page does: the same answer again.
      for (let tries = 0; r.status !== 200 && tries < 5; tries++) {
        assert.deepEqual([r.status, r.code], [503, 'BUSY']);
        r = await busy.api('POST', `/attempts/${attemptId}/answers`, pick(session.question));
      }
      assert.equal(ok(r).session.answered, i + 1);
      session = r.json.session;
    }
    assert.equal((await answers(db, attemptId)).length, 6);
    return `first replies ${statuses.join(' ')}`;
  });

  await check('after a restart with new surveys closed: still logged in, a survey is finished, and no new one starts', async () => {
    const { attemptId, session } = await other.start();
    ok(await other.api('POST', `/attempts/${attemptId}/answers`, pick(session.question)));
    await stopApp();
    await startApp({ ASSESSMENT_REGISTRATION: 'closed' });
    const refused = await early.api('POST', '/assessment', { acknowledged: true });
    assert.deepEqual([refused.status, refused.code], [503, 'REGISTRATION_CLOSED']);
    assert((await early.page('/survey/intro')).includes('New surveys are closed'));
    assert((await other.page('/dashboard')).includes('Resume Survey'));
    const overview = ok(await other.api('GET', '/assessment'));
    assert.deepEqual([overview.registrationOpen, overview.activeAttempt.attemptId], [false, attemptId]);
    const { question } = ok(await other.api('GET', `/attempts/${attemptId}`));
    assert.equal(ok(await other.api('POST', `/attempts/${attemptId}/answers`, pick(question))).session.answered, 2);
    assert.equal(ok(await other.api('POST', `/attempts/${attemptId}/finish`, {})).state, 'stopped_early');
    ok(await other.api('GET', `/attempts/${attemptId}/result`));
    assert.equal((await answers(db, attemptId)).length, 2);
    assert.equal(ok(await early.api('GET', '/attempts')).attempts.length, 1);
  });

  await check('student mode is closed: no survey, no student registration, invited people still register, results and stage insights stay readable', async () => {
    const [{ attemptId }] = ok(await busy.api('GET', '/attempts')).attempts;
    const releases = async () => (await db.select({ id: assessmentRelease.id }).from(assessmentRelease)).length;
    const before = await releases();
    assert(!(await early.page('/profile')).includes('Test version'), 'no banner above the pages');
    await stopApp();
    await startApp({ ASSESSMENT_MODE: '' });
    const refused = await early.api('POST', '/assessment', { acknowledged: true });
    assert.deepEqual([refused.status, refused.code], [503, 'RELEASE_BLOCKED']);
    assert((await early.page('/survey/intro')).includes('The survey is not open yet'));
    assert.deepEqual(ok(await journey.api('GET', `/attempts/${done.attemptId}/result`)), done.result);
    // The engine shows no draft question in this mode, so these can only be the copies that were saved with the result.
    for (const stage of [1, 3, 5]) assert.match(await journey.page(`/survey/${done.attemptId}/insights/${stage}`), new RegExp(`Stage (<!-- -->)?${stage}(<!-- -->)? completed`), `insight ${stage} stays readable`);
    assert((await journey.page(`/results/${done.attemptId}`)).includes('See the insights after each stage'));
    assert.equal(await releases(), before);

    // The notice is a draft, so nobody becomes a student either. Only an invited person can register.
    if (TERMS_VERSION.startsWith('draft-')) {
      const closed = ({ status, code }) => assert.deepEqual([status, code], [503, 'REGISTRATION_CLOSED']);
      const { email, password, inbox } = invited;
      const users = async (address) => (await db.select({ id: neonUser.id }).from(neonUser).where(eq(neonUser.email, address))).length;
      closed(await invited.act('sign-up', { name: 'Dummy Student', email, password }));
      assert.equal(await users(email), 0);
      for (const provider of ['google', 'github']) closed(await invited.act('social', { provider }));
      assert((await invited.open('/signup')).text.includes('Student accounts are not open yet'));
      closed(await unfinished.api('PUT', '/profile', { ...DETAILS, phoneNumber: unfinished.phone, unlistedCollegeName: 'Dummy College' }));
      assert((await unfinished.page('/onboarding')).includes('Student accounts are not open yet'));
      assert.equal((await db.select().from(userProfile).where(eq(userProfile.userId, unfinished.id))).length, 0);
      const { link } = await createInvitation(db, { actor: null, input: parseInvitation({ role: 'super_admin', name: 'Dummy Super Admin', email }) });
      assert.equal(await accept({ ...invited, inbox }, link), 'super_admin');
      assert.equal(await where(invited, '/login'), '/admin');
    }
    await stopApp();
    await startApp();
    ok(await busy.api('GET', `/attempts/${attemptId}`));
  });
} finally {
  if (server) await stopApp().catch(() => {});
  await two.close();
  await finish();
}
