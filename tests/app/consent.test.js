/** The consent notice: accepting and refusing it, a new version, ways around it, its history, and closed registration. */
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { and, asc, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as assessmentRoute from '../../src/app/api/assessment/route.js';
import * as attemptsRoute from '../../src/app/api/attempts/route.js';
import * as answersRoute from '../../src/app/api/attempts/[attemptId]/answers/route.js';
import * as finishRoute from '../../src/app/api/attempts/[attemptId]/finish/route.js';
import * as resultRoute from '../../src/app/api/attempts/[attemptId]/result/route.js';
import * as authRoute from '../../src/app/api/auth/[action]/route.js';
import * as consentRoute from '../../src/app/api/consent/route.js';
import * as acceptRoute from '../../src/app/api/invitations/accept/route.js';
import * as profileRoute from '../../src/app/api/profile/route.js';
import { assessmentAttempt, neonUser, studentConsent, studentProfile, userProfile } from '../../src/server/db/schema/index.js';
import { currentNotice, NOTICES, onboardingOpen, TERMS_VERSION } from '../../src/server/people/consent.js';
import { createInvitation } from '../../src/server/people/invitations.js';
import { parseInvitation } from '../../src/server/people/requests.js';
import { browser } from './browser.js';
import { NEON_TABLES, startNeonAuth } from './fake-neon-auth.js';
import { ACCEPTED, addCollege, addRelease, addUser, begin, createDatabase, databaseError, DAY, day, newPhone } from './helpers.js';

const OLD = 'draft-2026-12-27';
let client;
let db;
let neon;
beforeAll(async () => {
  process.env.ASSESSMENT_MODE = 'demonstration';
  ({ client, db } = await createDatabase());
  globalThis.__devtrackDb = { db };
  neon = startNeonAuth(client);
}, 60_000);
afterEach(() => vi.unstubAllEnvs());
afterAll(async () => {
  delete globalThis.__devtrackDb;
  await client.close();
});

const password = 'correct horse battery';
/** Someone who is logged in. */
async function person(values) {
  const userId = await addUser(db, values);
  const isStaff = ['staff', 'super_admin'].includes(values?.role);
  if (isStaff) await neon.addLogin(userId, { password });
  const who = browser(await neon.cookieFor(userId, { kind: isStaff ? 'password' : 'code' }));
  return {
    ...who, userId,
    start: (body = { acknowledged: true }) => who.send(assessmentRoute.POST, { body }),
    accept: (body = { version: TERMS_VERSION }, more) => who.send(consentRoute.POST, { body, ...more }),
    save: (body) => who.send(profileRoute.PUT, { method: 'PUT', body: { ...DETAILS, phoneNumber: newPhone(), ...body } }),
    attempts: async () => (await who.send(attemptsRoute.GET, { method: 'GET' })).body.attempts,
  };
}
const DETAILS = { name: 'Test Person', unlistedCollegeName: 'My College', course: 'B.Tech', department: 'CSE', yearOfStudy: 1, graduationYear: 2030 };
const consents = (userId) => db.select().from(studentConsent).where(eq(studentConsent.userId, userId)).orderBy(asc(studentConsent.acceptedAt));
const attemptsOf = (userId) => db.select().from(assessmentAttempt).where(eq(assessmentAttempt.userId, userId)).orderBy(asc(assessmentAttempt.attemptNumber));
/** Makes it look as if this student had begun the survey, and accepted only the old notice, before the notice changed. */
async function beganBefore(userId, attemptId) {
  await db.insert(studentConsent).values({ userId, termsVersion: OLD, acceptedAt: ACCEPTED });
  await db.update(assessmentAttempt).set({ termsVersion: OLD }).where(eq(assessmentAttempt.id, attemptId));
  await db.execute(sql`alter table student_consent disable trigger user`);
  await db.delete(studentConsent).where(and(eq(studentConsent.userId, userId), eq(studentConsent.termsVersion, TERMS_VERSION)));
  await db.execute(sql`alter table student_consent enable trigger user`);
}
const REFUSED = { status: 403, code: 'CONSENT_REQUIRED' };

describe('the notice', () => {
  it('has the approved wording', () => {
    expect(currentNotice()).toEqual({
      version: 'draft-2026-12-28',
      text: 'I am 18 or older. DevTrack Academy may store my profile details and survey answers to provide career recommendations. My college may access my profile details and survey results. Authorized DevTrack Academy administrators may access my survey results and, when necessary for platform administration or support, my individual answers. Each access to individual answers is recorded.',
    });
  });

  it('keeps every earlier text unchanged. A new text needs a new version, and a new line here', () => {
    const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 16);
    expect(Object.entries(NOTICES).map(([version, text]) => [version, hash(text)])).toEqual([['draft-2026-12-27', '46a8ca3c457495b1'], ['draft-2026-12-28', '59d84970afb84bfb']]);
  });
});

describe('accepting it', () => {
  it('the first profile saves the version and the time of our server', async () => {
    const who = await person({ role: null });
    const before = Date.now();
    expect((await who.save({ acceptedVersion: TERMS_VERSION })).status).toBe(200);
    const [consent, ...more] = await consents(who.userId);
    expect(more).toEqual([]);
    expect(consent.termsVersion).toBe(TERMS_VERSION);
    expect(Math.abs(consent.acceptedAt.getTime() - before)).toBeLessThan(10_000);
    expect((await who.start()).status).toBe(201);
    expect((await attemptsOf(who.userId))[0].termsVersion).toBe(TERMS_VERSION);
  });

  it('refusing it saves nothing at all', async () => {
    const who = await person({ role: null });
    expect(await who.save({})).toMatchObject(REFUSED);
    expect(await who.save({ acceptedVersion: OLD })).toMatchObject({ status: 409, code: 'CONFLICT' });
    for (const acceptedVersion of [true, false, '', 'x'.repeat(41), 1, [TERMS_VERSION]]) expect((await who.save({ acceptedVersion })).status).toBe(400);
    expect((await who.save({ accepted: true })).status).toBe(400);
    for (const table of [userProfile, studentProfile, studentConsent]) expect(await db.select().from(table).where(eq(table.userId, who.userId))).toEqual([]);
    expect(await who.accept()).toMatchObject({ status: 403, code: 'PROFILE_INCOMPLETE' });
    expect(await who.start()).toMatchObject({ status: 403, code: 'PROFILE_INCOMPLETE' });
  });

  it('accepting it again keeps the first time', async () => {
    const who = await person();
    const before = await consents(who.userId);
    const replies = await Promise.all([who.accept(), who.accept(), who.save({ acceptedVersion: TERMS_VERSION })]);
    expect(replies.map(({ status }) => status)).toEqual([200, 200, 200]);
    expect(await consents(who.userId)).toEqual(before);
  });
});

describe('after a new version', () => {
  it('no new survey starts until it is accepted, and the earlier record stays', async () => {
    const who = await person({ consent: OLD });
    expect(await who.start()).toMatchObject(REFUSED);
    // Other changes to the profile are possible, and are no consent.
    expect((await who.save({ course: 'M.Tech' })).status).toBe(200);
    expect(await who.start()).toMatchObject(REFUSED);
    expect(await attemptsOf(who.userId)).toEqual([]);

    expect(await who.accept()).toMatchObject({ status: 200, body: { version: TERMS_VERSION } });
    expect(await consents(who.userId)).toMatchObject([{ termsVersion: OLD, acceptedAt: ACCEPTED }, { termsVersion: TERMS_VERSION, acceptedAt: expect.any(Date) }]);
    expect((await who.start()).status).toBe(201);
  });

  it('a survey in progress and finished results are not interrupted', async () => {
    const who = await person();
    const { attemptId, session } = (await who.start()).body;
    await beganBefore(who.userId, attemptId);

    // "Start" opens the survey in progress.
    expect(await who.start()).toMatchObject({ status: 200, body: { attemptId } });
    const params = { attemptId };
    const { position, itemId, options } = session.question;
    expect((await who.send(answersRoute.POST, { params, body: { position, itemId, status: 'answered', value: options[0].value } })).status).toBe(200);
    expect((await who.send(finishRoute.POST, { params, body: {} })).status).toBe(200);
    expect((await who.send(resultRoute.GET, { method: 'GET', params })).status).toBe(200);
    expect(await who.attempts()).toMatchObject([{ attemptId, status: 'stopped_early' }]);

    // Only the next one needs the new notice.
    expect(await who.start()).toMatchObject(REFUSED);
    expect((await who.send(resultRoute.GET, { method: 'GET', params })).status).toBe(200);
    expect((await who.accept()).status).toBe(200);
    // The waiting time after a survey is over (cooldown.test.js).
    await db.update(assessmentAttempt).set({ closedAt: new Date(Date.now() - 30 * DAY) }).where(eq(assessmentAttempt.id, attemptId));
    expect((await who.start()).status).toBe(201);
    expect((await attemptsOf(who.userId)).map(({ termsVersion }) => termsVersion)).toEqual([OLD, TERMS_VERSION]);
  });

  it('a survey that has expired needs the new notice like any other new one', async () => {
    const who = await person();
    const { attemptId } = (await who.start()).body;
    await beganBefore(who.userId, attemptId);
    await db.update(assessmentAttempt).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(assessmentAttempt.id, attemptId));
    expect(await who.start()).toMatchObject(REFUSED);
    expect(await who.attempts()).toMatchObject([{ attemptId, status: 'expired' }]);
    expect((await who.accept()).status).toBe(200);
    expect((await who.start()).status).toBe(201);
  });
});

describe('ways around it', () => {
  it('the request cannot name a version, a time or a person', async () => {
    const who = await person({ consent: OLD });
    const other = await person({ consent: OLD });
    for (const extra of [{ termsVersion: TERMS_VERSION }, { acceptedVersion: TERMS_VERSION }, { accepted: true }, { userId: other.userId }]) expect((await who.start({ acknowledged: true, ...extra })).status).toBe(400);
    // The engine's own field has nothing to do with this notice.
    expect(await who.start({ acknowledged: true, consentVersion: TERMS_VERSION })).toMatchObject(REFUSED);
    for (const body of [{}, null, [], { version: 1 }, { version: '' }, { version: 'a b' }, { version: TERMS_VERSION, userId: other.userId }, { version: TERMS_VERSION, acceptedAt: '2020-01-01' }]) expect((await who.accept(body)).status).toBe(400);
    for (const version of [OLD, 'draft-2099-01-01', '2026-12-28', TERMS_VERSION.toUpperCase()]) expect(await who.accept({ version })).toMatchObject({ status: 409, code: 'CONFLICT' });
    for (const { userId } of [who, other]) expect((await consents(userId)).map(({ termsVersion }) => termsVersion)).toEqual([OLD]);
    expect(await attemptsOf(who.userId)).toEqual([]);
  });

  it('it needs the student’s own login, from our own site', async () => {
    const collegeId = await addCollege(db);
    for (const values of [{ role: 'super_admin' }, { role: 'staff', collegeId, permissions: ['students.view', 'students.approve', 'results.view'] }]) {
      const who = await person(values);
      expect((await who.accept()).status).toBe(404);
      expect(await consents(who.userId)).toEqual([]);
    }
    expect((await browser().send(consentRoute.POST, { body: { version: TERMS_VERSION } })).status).toBe(401);
    const who = await person({ consent: OLD });
    expect((await who.accept(undefined, { headers: { origin: 'https://other.example' } })).code).toBe('FORBIDDEN_ORIGIN');
    await db.update(userProfile).set({ status: 'suspended' }).where(eq(userProfile.userId, who.userId));
    expect((await who.accept()).code).toBe('ACCOUNT_BLOCKED');
    expect(await consents(who.userId)).toHaveLength(1);
  });

  it('many starts at the same moment do not help', async () => {
    const who = await person({ consent: OLD });
    const replies = await Promise.all(Array.from({ length: 6 }, () => who.start()));
    expect(replies.map(({ code }) => code)).toEqual(Array(6).fill('CONSENT_REQUIRED'));
    expect(await attemptsOf(who.userId)).toEqual([]);
  });

  it('the database itself refuses a survey without the consent', async () => {
    const userId = await addUser(db, { consent: OLD });
    expect(await databaseError(begin(db, userId, await addRelease(db)))).toContain('assessment_attempt_consent_fk');
  });
});

describe('the history', () => {
  it('cannot be changed or removed, except with the whole account', async () => {
    const userId = await addUser(db);
    await begin(db, userId, await addRelease(db));
    const mine = eq(studentConsent.userId, userId);
    expect(await databaseError(db.update(studentConsent).set({ acceptedAt: day(5) }).where(mine))).toContain('student_consent rows cannot be changed');
    expect(await databaseError(db.delete(studentConsent).where(mine))).toContain('student_consent rows cannot be changed');
    expect(await databaseError(db.execute(sql`truncate student_consent cascade`))).toContain('student_consent rows cannot be changed');
    expect(await consents(userId)).toHaveLength(1);
    // As when Neon Auth deletes the user: its database role looks for tables only in its own schema.
    await db.transaction(async (tx) => {
      await tx.execute(sql`set local search_path = neon_auth`);
      await tx.delete(neonUser).where(eq(neonUser.id, userId));
    });
    expect(await consents(userId)).toEqual([]);
    expect(await attemptsOf(userId)).toEqual([]);
  });

  it('the migration keeps what students accepted before, with the time, and links their surveys to it', async () => {
    const old = new PGlite();
    try {
      const { entries } = JSON.parse(readFileSync('migrations/meta/_journal.json', 'utf8'));
      const run = (list) => list.reduce(async (before, { tag }) => { await before; await old.exec(readFileSync(`migrations/${tag}.sql`, 'utf8')); }, Promise.resolve());
      const at = entries.findIndex(({ tag }) => tag === '0005_consent_history');
      await old.exec(NEON_TABLES);
      await run(entries.slice(0, at));
      const [id, attemptId, releaseId] = [randomUUID(), randomUUID(), randomUUID()];
      await old.exec(`
        insert into neon_auth."user" (id, name, email) values ('${id}', 'Old Student', 'old@example.com');
        insert into user_profile (user_id, role) values ('${id}', 'student');
        insert into student_profile (user_id, phone_number, course, department, year_of_study, graduation_year, terms_version, terms_accepted_at) values ('${id}', '+919876543210', 'B.Tech', 'CSE', 1, 2030, '${OLD}', '2026-12-27T10:11:12Z');
        insert into assessment_release (id, fingerprint, engine_version, compatibility_key, bank_version, mode, policy_hash, component_hashes) values ('${releaseId}', 'f', 'e', 'c', 'b', 'demonstration', 'p', '{}');
        insert into assessment_attempt (id, user_id, release_id, attempt_number, seed, created_at, updated_at, expires_at) values ('${attemptId}', '${id}', '${releaseId}', 1, 's', now(), now(), now());`);
      await run(entries.slice(at));
      const migrated = drizzle(old);
      expect(await migrated.select().from(studentConsent)).toEqual([{ userId: id, termsVersion: OLD, acceptedAt: new Date('2026-12-27T10:11:12Z') }]);
      expect(await migrated.select({ termsVersion: assessmentAttempt.termsVersion }).from(assessmentAttempt)).toEqual([{ termsVersion: OLD }]);
    } finally {
      await old.close();
    }
  });
});

describe('registration of real students', () => {
  const act = (who, action, body) => who.send(authRoute.POST, { params: { action }, body });
  const closed = { status: 503, code: 'REGISTRATION_CLOSED' };
  const close = () => vi.stubEnv('ASSESSMENT_MODE', '');

  it('stays closed with a draft notice, and opens only with an approved one or in the demonstration', () => {
    const open = (mode, version) => { vi.stubEnv('ASSESSMENT_MODE', mode); return onboardingOpen(version); };
    expect(['', undefined, 'student', 'Demonstration'].map((mode) => open(mode))).toEqual([false, false, false, false]);
    expect(open('', '2027-01-15')).toBe(true);
    expect(open('demonstration')).toBe(true);
  });

  it('nobody can register, log in with Google, or save a profile', async () => {
    const newcomer = await person({ role: null });
    const existing = await person({ consent: OLD });
    close();
    const sent = neon.sent.length;
    const account = { name: 'New Student', email: `${randomUUID()}@example.com`, password };
    expect(await act(browser(), 'sign-up', account)).toMatchObject(closed);
    for (const provider of ['google', 'github']) expect(await act(browser(), 'social', { provider })).toMatchObject(closed);
    // A code login cannot create an account either, and an unknown email gets the same answers as a known one.
    expect(await act(browser(), 'send-login-code', { email: account.email })).toMatchObject({ status: 200, body: {} });
    expect(await act(browser(), 'sign-in-code', { email: account.email, code: '123456' })).toMatchObject({ status: 400, code: 'INVALID_OTP' });
    expect(neon.sent).toHaveLength(sent);
    expect(await newcomer.save({ acceptedVersion: TERMS_VERSION })).toMatchObject(closed);
    expect(await db.select().from(userProfile).where(eq(userProfile.userId, newcomer.userId))).toEqual([]);
    const [{ email }] = await db.select().from(neonUser).where(eq(neonUser.id, existing.userId));
    const who = browser();
    expect(await act(who, 'send-login-code', { email })).toMatchObject({ status: 200, body: {} });
    expect((await act(who, 'sign-in-code', { email, code: neon.codeFor(email) })).status).toBe(200);
    expect(await existing.accept()).toMatchObject(closed);
    expect(await consents(existing.userId)).toHaveLength(1);
  });

  it('an invited person can still register, but only with the secret link and that email', async () => {
    const email = `${randomUUID()}@example.com`;
    const collegeId = await addCollege(db);
    const { link } = await createInvitation(db, { actor: null, input: parseInvitation({ name: 'New Staff', email, collegeId, permissions: [] }) });
    const token = link.split('#')[1];
    close();
    const account = { name: 'New Staff', email, password };
    const who = browser();
    expect(await act(who, 'sign-up', account)).toMatchObject(closed);
    expect(await act(who, 'sign-up', { ...account, email: `${randomUUID()}@example.com`, token })).toMatchObject(closed);
    expect((await act(who, 'sign-up', { ...account, token: 'x'.repeat(43) })).code).toBe('INVITATION_INVALID');
    expect((await act(who, 'sign-up', { ...account, token: 1 })).status).toBe(400);
    expect((await act(who, 'sign-up', { ...account, email: email.toUpperCase(), token })).status).toBe(200);
    expect(JSON.stringify(neon.sent.at(-1))).not.toContain(token);
    await act(who, 'verify-email', { email, code: neon.codeFor(email) });
    expect(await who.send(acceptRoute.POST, { body: { token, password } })).toMatchObject({ status: 200, body: { role: 'staff' } });
  });
});
