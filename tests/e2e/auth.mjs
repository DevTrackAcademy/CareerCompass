/**
 * Logins, roles and colleges on the running application with the REAL Neon Auth, on the branch in .env.local:
 *
 *   npm run build && npm start          in one terminal
 *   npm run test:e2e                    in another
 *
 * What protects the project, and what is left behind: see live.mjs. Prints no secrets.
 */
import assert from 'node:assert/strict';
import { and, asc, count, eq, inArray, notInArray, or, sql } from 'drizzle-orm';
import { assessmentAttempt, auditLog, college, invitation, neonAccount, neonSession, neonUser, studentConsent, studentProfile, userProfile } from '../../src/server/db/schema/index.js';
import { PERMISSION_IDS } from '../../src/lib/roles.js';
import { loginNote } from '../../src/server/auth.js';
import { currentNotice } from '../../src/server/people/consent.js';
import { createInvitation } from '../../src/server/people/invitations.js';
import { parseInvitation } from '../../src/server/people/requests.js';
import { accept, atNeon, browser, check, collegeIds, db, DETAILS, emails, finish, isOwnApp, logIn, logInWithCode, newCollegeName, newPassword, newPerson, ok, SITE, toProvider, where } from './live.mjs';

const [student, other, superAdmin, secondAdmin, staff, staffB, owner] = await Promise.all(Array.from({ length: 7 }, newPerson));
const inviteStaff = async (who, collegeId, permissions) => ok(await superAdmin.send('POST', '/api/invitations', { name: 'Dummy Staff', email: who.email, collegeId, permissions })).link;
/**
 * A login at Neon directly, without our site. With `rememberMe: false` it is a short one of a day, which our site does not
 * offer. Without its cookie "dont_remember", Neon takes the same session for a normal one that is due for renewal.
 */
async function logInAtNeon(who, more) {
  const reply = await atNeon('sign-in/email', { email: who.email, password: who.password, ...more });
  assert.equal(reply.status, 200);
  return new Map(reply.headers.getSetCookie().map((line) => /^([^=]+)=([^;]*)/.exec(line).slice(1)));
}
const tokenOf = (jar) => decodeURIComponent(jar.get('__Secure-neon-auth.session_token')).split('.')[0];
/** The same cookies with the note of a login with a code, which our site gives only itself. */
const asCodeLogin = (jar) => new Map([...jar, /^([^=]+)=([^;]*)/.exec(loginNote('code', tokenOf(jar))).slice(1)]);
/** Only a password login at Neon can be a short one, so these students get a password first. That ends every session. */
async function addPassword(who) {
  ok(await who.act('request-reset', { email: who.email }));
  ok(await who.act('reset-password', { email: who.email, code: (await who.inbox.nextCode()).code, password: who.password }));
  await logInWithCode(who);
}
const without = (jar, name) => new Map([...jar].filter(([key]) => !key.endsWith(name)));
/** Until when the session in these cookies lasts, in Neon's own table. */
async function hoursLeft(jar) {
  const token = tokenOf(jar);
  const [row] = await db.select({ hours: sql`extract(epoch from ${neonSession.expiresAt} - now())::float / 3600` }).from(neonSession).where(eq(neonSession.token, token));
  return Math.round(row.hours);
}
const inviteAdmin = (who, email) => who.send('POST', '/api/invitations', { role: 'super_admin', name: 'Dummy Super Admin', email });
const studentsPage = async (collegeId) => (await superAdmin.open(`/admin/colleges/${collegeId}`)).text;
const [nameA, nameB] = [newCollegeName(), newCollegeName()];
let a;
let b;
let studentId;
let attemptId;
let answered;

try {
  await check('a cancelled Google login returns to the login page, leaves nothing behind, and can be tried again', async () => {
    const accounts = () => Promise.all([neonUser, neonAccount, neonSession].map(async (table) => (await db.select({ n: count() }).from(table))[0].n));
    const before = await accounts();
    const visitor = browser();
    const { page, cookie } = await toProvider(ok(await visitor.act('social', { provider: 'google' })).url);
    assert.equal(page.hostname, 'accounts.google.com');
    // What the browser does when the visitor presses "Cancel" at Google.
    const cancelled = await fetch(`${process.env.NEON_AUTH_BASE_URL}/callback/google?${new URLSearchParams({ error: 'access_denied', state: page.searchParams.get('state') })}`, { redirect: 'manual', headers: { cookie } });
    const to = cancelled.headers.get('location');
    assert.equal(to, `${SITE}/login?error=access_denied`);
    const login = await visitor.open(to.replace(SITE, ''));
    assert.equal(login.status, 200);
    assert(login.text.includes('The login was cancelled') && !login.text.includes('This login did not work'));
    assert.deepEqual(await accounts(), before, 'no account, login or session may be left');
    assert.equal((await toProvider(ok(await visitor.act('social', { provider: 'google' })).url)).page.hostname, 'accounts.google.com');
    return isOwnApp(page) ? 'own Google credentials' : 'Google still uses Neon\'s shared credentials: there, "Cancel" ends on a page of Neon';
  });

  await Promise.all([
    check('student: a code by email creates the account and logs in', async () => {
      const { act, email, inbox } = student;
      ok(await act('send-login-code', { email }));
      const { code, subject } = await inbox.nextCode();
      assert.equal((await act('sign-in-code', { email, code: code === '000000' ? '111111' : '000000' })).code, 'INVALID_OTP');
      const login = await act('sign-in-code', { email, code });
      assert.deepEqual([login.status, login.json], [200, {}]);
      const cookie = login.set.find((line) => line.includes('session_token='));
      for (const rule of [/HttpOnly/i, /Secure/i, /SameSite=Lax/i, /Max-Age=604800/i]) assert.match(cookie, rule);
      assert.notEqual((await browser().act('sign-in-code', { email, code })).status, 200, 'a code works once');
      assert.deepEqual(await db.select({ verified: neonUser.emailVerified }).from(neonUser).where(eq(neonUser.email, email)), [{ verified: true }]);
      assert.equal(await where(student, '/login'), '/onboarding');
      assert.equal(await where(student, '/dashboard'), '/onboarding');
      assert.equal((await browser().act('sign-up', { name: 'Dummy Student', email, password: newPassword() })).code, 'LOGIN_REFUSED');
      return `email "${subject}"`;
    }),
    check('second student and first Super Admin', async () => {
      await logInWithCode(other);
      const { link } = await createInvitation(db, { actor: null, input: parseInvitation({ role: 'super_admin', name: 'Dummy Super Admin', email: superAdmin.email }) });
      assert.equal(await accept(superAdmin, link), 'super_admin');
      assert.equal(await where(superAdmin, '/login'), '/admin');
    }),
    check('an email that a stranger registered first belongs to its owner', async () => {
      const stranger = { email: owner.email, password: newPassword() };
      assert.equal((await atNeon('sign-up/email', { name: 'Dummy Stranger', ...stranger })).status, 200);
      await owner.inbox.nextCode();
      await logInWithCode(owner);
      assert.equal(await where(owner, '/dashboard'), '/onboarding');
      const reply = await atNeon('sign-in/email', stranger);
      if (reply.status !== 200) return `Neon refuses the password of the stranger (${reply.status})`;
      const jar = new Map(reply.headers.getSetCookie().map((line) => /^([^=]+)=([^;]*)/.exec(line).slice(1)));
      assert.equal(await where(browser(jar), '/dashboard'), '/account');
      assert.equal((await browser(jar).send('PUT', '/api/profile', { ...DETAILS, phoneNumber: owner.phone, unlistedCollegeName: 'Dummy College' })).code, 'ACCOUNT_BLOCKED');
      return 'Neon accepts the password of the stranger, our site does not';
    }),
    check('GitHub is ready, or says that it is not', async () => {
      const github = await browser().act('social', { provider: 'github' });
      if (github.status !== 200) {
        assert.equal(github.code, 'LOGIN_REFUSED');
        return 'not set up: node tests/e2e/set-up-login.mjs github';
      }
      const { page } = await toProvider(github.json.url);
      assert.deepEqual([page.hostname, isOwnApp(page)], ['github.com', true]);
      return 'set up';
    }),
  ]);

  await Promise.all([
    check('Super Admin adds two colleges and invites staff: one permission in the first, all in the second', async () => {
      [a, b] = await Promise.all([nameA, nameB].map(async (name) => ok(await superAdmin.send('POST', '/api/colleges', { name, city: 'Pune' })).id));
      collegeIds.push(a, b);
      const roles = await Promise.all([[staff, a, ['students.approve']], [staffB, b, PERMISSION_IDS]].map(async ([who, collegeId, permissions]) => accept(who, await inviteStaff(who, collegeId, permissions))));
      assert.deepEqual(roles, ['staff', 'staff']);
      assert.equal(await where(staff, '/login'), '/staff');
    }),
    check('a Super Admin assigns a second one', async () => {
      assert.equal(await accept(secondAdmin, ok(await inviteAdmin(superAdmin, secondAdmin.email)).link), 'super_admin');
      assert.equal(await where(secondAdmin, '/login'), '/admin');
    }),
  ]);

  await check('password reset by email ends every session', async () => {
    const old = staff.copy();
    const visitor = browser();
    ok(await visitor.act('request-reset', { email: staff.email }));
    const { code, subject } = await staff.inbox.nextCode();
    const password = newPassword();
    ok(await visitor.act('reset-password', { email: staff.email, code, password }));
    assert.equal(await where(old, '/staff'), '/login');
    assert.equal((await old.send('GET', '/api/attempts')).status, 401);
    assert.equal((await visitor.act('sign-in', { email: staff.email, password: staff.password })).code, 'INVALID_EMAIL_OR_PASSWORD');
    staff.password = password;
    await logIn(staff);
    assert.equal(await where(staff, '/login'), '/staff');
    return `email "${subject}"`;
  });

  await check('without the consent notice nobody becomes a student, and nothing is saved', async () => {
    const [{ id }] = await db.select({ id: neonUser.id }).from(neonUser).where(eq(neonUser.email, student.email));
    const { version, text } = currentNotice();
    const page = (await student.open('/onboarding')).text;
    assert(page.includes(text), 'the page shows the current text');
    assert(!/<input[^>]*id="accepted"[^>]*checked/.test(page), 'the box is not ticked in advance');
    const put = async (more) => { const { status, code } = await student.send('PUT', '/api/profile', { ...DETAILS, phoneNumber: student.phone, acceptedVersion: undefined, collegeId: a, ...more }); return [status, code]; };
    assert.deepEqual(await put({}), [403, 'CONSENT_REQUIRED']);
    assert.deepEqual(await put({ acceptedVersion: 'draft-2026-12-27' }), [409, 'CONFLICT']);
    for (const more of [{ acceptedVersion: true }, { accepted: true }]) assert.equal((await put(more))[0], 400);
    assert.deepEqual([(await student.send('POST', '/api/consent', { version })).code, (await student.send('POST', '/api/assessment', { acknowledged: true })).code], ['PROFILE_INCOMPLETE', 'PROFILE_INCOMPLETE']);
    for (const table of [userProfile, studentProfile, studentConsent]) assert.equal((await db.select().from(table).where(eq(table.userId, id))).length, 0);
    return version;
  });

  await check('students accept the notice and complete their profiles', async () => {
    ok(await student.send('PUT', '/api/profile', { ...DETAILS, phoneNumber: student.phone, name: 'Dummy Renamed', collegeId: a }));
    ok(await other.send('PUT', '/api/profile', { ...DETAILS, phoneNumber: other.phone, collegeId: b }));
    assert.equal(await where(student, '/login'), '/dashboard');
    const saved = await db.select({ version: studentConsent.termsVersion, age: sql`extract(epoch from now() - ${studentConsent.acceptedAt})::float` }).from(studentConsent).innerJoin(neonUser, eq(neonUser.id, studentConsent.userId)).where(eq(neonUser.email, student.email));
    assert.deepEqual(saved.map(({ version }) => version), [currentNotice().version]);
    assert(saved[0].age >= 0 && saved[0].age < 60, 'the time of acceptance is the server time');
    const page = await student.open('/profile');
    for (const text of ['Dummy Renamed', student.phone, nameA, 'Waiting for college approval']) assert(page.text.includes(text), text);
  });

  await Promise.all([
    check('a short login is never made longer by our site', async () => {
      await addPassword(student);
      const jar = asCodeLogin(await logInAtNeon(student, { rememberMe: false }));
      assert.equal(await hoursLeft(jar), 24);
      // Each time without the signed copy, as after five minutes.
      const visits = {
        page: (who) => who.open('/dashboard'),
        API: (who) => who.send('GET', '/api/attempts'),
        'login page': (who) => who.open('/login'),
        'API that proxy.js does not see': (who) => who.send('PUT', '/api/profile', { ...DETAILS, phoneNumber: student.phone, name: 'Dummy Renamed Again', collegeId: a }),
        'return from Google with an invented code': (who) => who.open('/dashboard?neon_auth_session_verifier=x'),
      };
      for (const [name, visit] of Object.entries(visits)) {
        const { status } = await visit(browser(new Map(jar)));
        assert(status < 400, `${name}: ${status}`);
        assert.equal(await hoursLeft(jar), 24, name);
      }
      return `still 24 h after ${Object.keys(visits).length} kinds of visits`;
    }),
    check('a normal login goes on for seven days, in the database and in the browser', async () => {
      await addPassword(other);
      assert.equal(await hoursLeft(other.jar), 168);
      const jar = asCodeLogin(without(await logInAtNeon(other, { rememberMe: false }), 'dont_remember'));
      assert.equal(await hoursLeft(jar), 24);
      const who = browser(jar);
      // Read without proxy.js, where the browser could not get the new cookie.
      assert.equal(await where(who, '/login'), '/dashboard');
      assert.equal(await hoursLeft(jar), 24);
      const { status, set } = await who.open('/dashboard');
      assert.equal(status, 200);
      const cookie = set.find((line) => line.includes('session_token='));
      assert(cookie, 'the browser must get the renewed cookie');
      for (const rule of [/Max-Age=604800/i, /HttpOnly/i, /Secure/i, /SameSite=Lax/i]) assert.match(cookie, rule);
      assert.equal(await hoursLeft(jar), 168);
      const next = await who.open('/dashboard');
      assert.deepEqual([next.status, next.set], [200, []], 'the next page asks Neon nothing');
      return '24 h became 168 h';
    }),
  ]);

  await check('each page opens only for its role', async () => {
    const people = { visitor: browser(), student, staff, superAdmin };
    const pages = { '/dashboard': 'student', '/profile': 'student', '/history': 'student', '/survey/intro': 'student', '/staff': 'staff', '/admin': 'superAdmin', '/admin/students': 'superAdmin', [`/admin/colleges/${a}`]: 'superAdmin' };
    const wrong = [];
    await Promise.all(Object.entries(pages).flatMap(([path, owner]) => Object.entries(people).map(async ([name, who]) => {
      const expected = name === 'visitor' ? '/login' : name === owner ? 200 : 404;
      const seen = await where(who, path);
      if (seen !== expected) wrong.push(`${name} ${path}: ${seen}`);
    })));
    assert.deepEqual(wrong, []);
    // The separate staff login and the College Admin page are gone.
    for (const path of ['/login/staff', '/college']) for (const who of Object.values(people)) assert.equal(await where(who, path), 404);
    return `${Object.keys(pages).length * Object.keys(people).length} combinations`;
  });

  const rows = await db.select({ id: neonUser.id, email: neonUser.email }).from(neonUser).where(inArray(neonUser.email, emails));
  const idOf = (who) => rows.find(({ email }) => email === who.email).id;
  studentId = idOf(student);

  await check('staff do only what is allowed', async () => {
    const before = (await staff.open('/staff')).text;
    assert(before.includes(student.email) && !before.includes(student.phone), 'a waiting student is shown without a phone number');
    ok(await staff.send('PATCH', `/api/students/${studentId}`, { decision: 'approve' }));
    assert(!(await staff.open('/staff')).text.includes(student.email), 'approved students need another permission');
    assert((await studentsPage(a)).includes(student.phone), 'the Super Admin sees the approved student');
    assert(!(await studentsPage(b)).includes(student.email), 'and only in the right college');
  });

  await check('a survey from start to result', async () => {
    let session;
    const stages = [];
    ({ attemptId, session } = ok(await student.send('POST', '/api/assessment', { acknowledged: true })));
    while (session.question) {
      const { position, itemId, options } = session.question;
      let completedStage;
      ({ session, completedStage } = ok(await student.send('POST', `/api/attempts/${attemptId}/answers`, { position, itemId, status: 'answered', value: options.at(-1).value })));
      if (completedStage) stages.push(completedStage);
    }
    answered = session.answered;
    assert.deepEqual([session.state, stages.slice(0, 3), stages.at(-1)], ['completed', [1, 2, 3], 5]);
    // High interest everywhere: the engine itself ends such a survey before question 50, and it counts in full below.
    assert(answered < 50, `${answered} questions`);
    for (const stage of stages) assert.deepEqual([await where(student, `/survey/${attemptId}/insights/${stage}`), await where(other, `/survey/${attemptId}/insights/${stage}`), await where(staff, `/survey/${attemptId}/insights/${stage}`)], [200, 404, 404]);
    assert.equal((await other.send('GET', `/api/attempts/${attemptId}`)).status, 404);
    assert.equal((await staff.send('GET', `/api/attempts/${attemptId}/answers`)).status, 404);
    assert.equal(await where(student, `/results/${attemptId}`), 200);
    assert.equal(await where(other, `/results/${attemptId}`), 404);
    const RESULT = /Latest completed survey:/;
    const showsResult = async () => RESULT.test((await staff.open('/staff')).text);
    assert.equal(await showsResult(), false);
    ok(await superAdmin.send('PATCH', `/api/people/${idOf(staff)}`, { collegeId: a, permissions: PERMISSION_IDS }));
    assert.equal(await showsResult(), true, 'the permission works from the next request on');
    assert(RESULT.test(await studentsPage(a)), 'a Super Admin sees the results of every college');
    // The next survey has to wait. Staff cannot change that, whatever they may do, and do not see it. A Super Admin can, for one survey.
    const start = () => student.send('POST', '/api/assessment', { acknowledged: true });
    const allowOne = (who) => who.send('POST', `/api/students/${studentId}/exception`, { reason: 'Dummy reason' });
    const waits = async () => { const { status, code } = await start(); assert.deepEqual([status, code], [409, 'SURVEY_COOLDOWN']); };
    await waits();
    assert.deepEqual([(await allowOne(staff)).status, (await staff.send('PUT', '/api/cooldown', { days: 0 })).status], [404, 404]);
    assert((await studentsPage(a)).includes('Allow one survey') && !/Allow one survey|Next survey/.test((await staff.open('/staff')).text));
    ok(await allowOne(superAdmin));
    // A newer survey, stopped early, does not take its place.
    const { attemptId: newer } = ok(await start());
    ok(await student.send('POST', `/api/attempts/${newer}/finish`, {}));
    const [atStaff, atAdmin, own] = [(await staff.open('/staff')).text, await studentsPage(a), (await student.open('/dashboard')).text];
    assert(RESULT.test(atStaff) && atAdmin.includes(attemptId) && !atAdmin.includes(newer), 'the completed result stays');
    const warning = 'Test version — questions and results are not final';
    assert(atStaff.includes(warning) && atAdmin.includes(warning), 'draft results carry the warning');
    assert(own.includes('Test version') && !own.includes(warning), 'the student sees the label at the result, and no banner above the page');
    assert(!(await staff.open('/staff')).text.includes(attemptId), 'staff get no way to the single answers');
    // One that is finished at the closing questions is completed, and takes its place. The checks below use this one.
    const earlier = attemptId;
    await waits();
    ok(await allowOne(superAdmin));
    ({ attemptId, session } = ok(await start()));
    while (session.question.stage <= 5) {
      const { position, itemId, options } = session.question;
      ({ session } = ok(await student.send('POST', `/api/attempts/${attemptId}/answers`, { position, itemId, status: 'answered', value: options.at(-1).value })));
    }
    assert(!(await studentsPage(a)).includes(attemptId), 'not before it is completed');
    const { state, answered: all } = ok(await student.send('POST', `/api/attempts/${attemptId}/finish`, {}));
    assert.deepEqual([state, all], ['completed', session.answered + 3]);
    answered = all;
    const now = await studentsPage(a);
    assert(now.includes(attemptId) && !now.includes(earlier) && RESULT.test((await staff.open('/staff')).text));
    assert.deepEqual([await where(student, `/results/${attemptId}`), await where(other, `/results/${attemptId}`)], [200, 404]);
  });

  await check('single answers: only for a Super Admin, and always recorded', async () => {
    const path = `/api/answers/${attemptId}`;
    const views = () => db.select().from(auditLog).where(and(eq(auditLog.action, 'answers.view'), eq(auditLog.attemptId, attemptId)));
    assert.deepEqual(PERMISSION_IDS, (await db.select().from(userProfile).where(eq(userProfile.userId, idOf(staff))))[0].permissions, 'staff have every permission here');
    for (const [who, status] of [[browser(), 401], [student, 404], [other, 404], [staff, 404], [staffB, 404]]) assert.equal((await who.send('POST', path, {})).status, status);
    assert.equal((await superAdmin.send('GET', path)).status, 405);
    assert.equal((await views()).length, 0);
    const { answers } = ok(await superAdmin.send('POST', path, {}));
    assert.equal(answers.length, answered);
    assert(answers.slice(0, -3).every(({ text, answer }) => text && answer));
    assert(answers.slice(-3).every(({ text, status, answer }) => text && status === 'skipped' && answer === null), 'the skipped closing questions');
    const log = await views();
    assert.deepEqual(log.map(({ actorUserId, targetUserId }) => [actorUserId, targetUserId]), [[idOf(superAdmin), studentId]]);
    return `${answered} answers, 1 record`;
  });

  await check('a college never reaches another one', async () => {
    const { id: invitationId } = ok(await superAdmin.send('POST', '/api/invitations', { name: 'Dummy Staff', email: emails[emails.push(`dummy-${newPassword().toLowerCase()}@example.com`) - 1], collegeId: a, permissions: [] }));
    /** Everything of the first college that somebody could change. */
    const state = async () => JSON.stringify(await Promise.all([
      db.select().from(college).where(eq(college.id, a)),
      db.select().from(userProfile).where(eq(userProfile.collegeId, a)).orderBy(asc(userProfile.userId)),
      db.select().from(invitation).where(eq(invitation.collegeId, a)).orderBy(asc(invitation.id)),
      db.select().from(assessmentAttempt).where(or(eq(assessmentAttempt.id, attemptId), eq(assessmentAttempt.userId, studentId))),
    ]));
    const before = await state();
    const attacks = [
      ['PATCH', `/api/students/${studentId}`, { decision: 'approve' }],
      ['PATCH', `/api/students/${studentId}`, { decision: 'reject' }],
      ...[studentId, idOf(staff), idOf(superAdmin)].map((id) => ['PATCH', `/api/people/${id}`, { status: 'suspended' }]),
      ['POST', `/api/students/${studentId}/exception`, { reason: 'Dummy reason' }],
      ['PUT', '/api/cooldown', { days: 0 }],
      ['PATCH', `/api/people/${idOf(staff)}`, { collegeId: b, permissions: [] }],
      ['DELETE', `/api/people/${idOf(staff)}`],
      ['POST', '/api/invitations', { name: 'Dummy Staff', email: 'x@example.com', collegeId: a, permissions: PERMISSION_IDS }],
      ['PATCH', `/api/colleges/${a}`, { status: 'suspended' }],
      ['DELETE', `/api/invitations/${invitationId}`],
      ['GET', `/api/attempts/${attemptId}`],
      ['GET', `/api/attempts/${attemptId}/result`],
      ['GET', `/api/attempts/${attemptId}/answers`],
      ['POST', `/api/attempts/${attemptId}/finish`, {}],
      ['PUT', `/api/attempts/${attemptId}/feedback`, { responseType: 'aligned', preferredCareerIds: [], suggestedRoles: [] }],
    ];
    const outsiders = { visitor: [browser(), 401], 'student of B': [other, 404], 'staff of B': [staffB, 404] };
    const wrong = [];
    await Promise.all(Object.entries(outsiders).flatMap(([name, [who, expected]]) => attacks.map(async ([method, path, body]) => {
      const { status, text } = await who.send(method, path, body);
      if (status !== expected || text.includes(student.email)) wrong.push(`${name}: ${method} ${path.replace(/[0-9a-f-]{36}/, 'ID')} ${status}`);
    })));
    assert.deepEqual(wrong, []);
    assert.equal(await state(), before, 'nothing in the first college may change');

    // The college comes from the account. Naming another one in the request changes nothing.
    const { status, text } = await staffB.send('GET', `/staff?collegeId=${a}&college=${a}`, undefined, { 'x-college-id': a, 'x-user-role': 'super_admin' });
    assert.equal(status, 200);
    assert(text.includes(other.email), 'the own student is shown');
    for (const secret of [student.email, staff.email, studentId, attemptId, nameA]) assert(!text.includes(secret), '/staff shows something of the other college');
    for (const extra of [{ collegeStatus: 'approved' }, { role: 'staff' }, { role: 'super_admin' }]) assert.equal((await other.send('PUT', '/api/profile', { ...DETAILS, phoneNumber: other.phone, collegeId: b, ...extra })).status, 400);
    return `${attacks.length * Object.keys(outsiders).length} requests refused`;
  });

  await check('staff cannot manage colleges, give roles or widen their own access', async () => {
    const mine = `/api/people/${idOf(staffB)}`;
    const attempts = [
      ['POST', '/api/colleges', { name: 'Dummy College', city: 'Pune' }],
      ['PATCH', `/api/colleges/${b}`, { status: 'suspended' }],
      ['POST', '/api/invitations', { name: 'Dummy Staff', email: 'x@example.com', collegeId: b, permissions: [] }],
      ['PATCH', mine, { collegeId: a, permissions: PERMISSION_IDS }],
      ['PATCH', mine, { role: 'super_admin' }],
      ['PATCH', mine, { status: 'active' }],
      ['DELETE', mine],
      ['PUT', '/api/profile', { ...DETAILS, phoneNumber: staffB.phone, collegeId: a }],
    ];
    const profile = async () => (await db.select().from(userProfile).where(eq(userProfile.userId, idOf(staffB))))[0];
    const before = await profile();
    for (const [method, path, body] of attempts) assert.equal((await staffB.send(method, path, body)).status, 404, `${method} ${path}`);
    // A role comes only with an accepted invitation, and never together with a college.
    assert.equal((await superAdmin.send('PATCH', mine, { role: 'super_admin' })).status, 400);
    assert.equal((await superAdmin.send('POST', '/api/invitations', { name: 'Dummy Staff', email: 'x@example.com', collegeId: b, permissions: [], role: 'super_admin' })).status, 400);
    assert.deepEqual(await profile(), before);
    return `${attempts.length} attempts refused`;
  });

  await check('Super Admin moves, removes and invites a staff member again', async () => {
    const person = `/api/people/${idOf(staffB)}`;
    ok(await superAdmin.send('PATCH', person, { collegeId: a, permissions: ['students.view'] }));
    let { text } = await staffB.open('/staff');
    assert(text.includes(student.email) && !text.includes(other.email), 'only the new college is shown');
    ok(await superAdmin.send('DELETE', person));
    assert.equal(await where(staffB, '/staff'), '/account', 'a password opens nothing without a role');
    assert.equal((await staffB.send('PATCH', `/api/students/${studentId}`, { decision: 'reject' })).status, 403);
    // The login still exists, so the new invitation takes the same password.
    const token = (await inviteStaff(staffB, b, PERMISSION_IDS)).split('#')[1];
    assert.equal(ok(await staffB.send('POST', '/api/invitations/open', { token })).hasAccount, true);
    assert.equal(ok(await staffB.send('POST', '/api/invitations/accept', { token, password: staffB.password })).role, 'staff');
    ({ text } = await staffB.open('/staff'));
    assert(text.includes(other.email) && !text.includes(student.email));
  });

  await check('Super Admins are equal, suspend and remove each other, and one always stays', async () => {
    for (const who of [staff, student]) assert.equal((await inviteAdmin(who, 'x@example.com')).status, 404);
    const second = idOf(secondAdmin);
    const [first, path] = [idOf(superAdmin), second].map((id) => `/api/people/${id}`);
    const page = (await secondAdmin.open('/admin')).text;
    assert(page.includes(superAdmin.email) && page.includes(staff.email) && page.includes(nameA), 'the new one sees everything');
    for (const who of [staff, student]) for (const [method, body] of [['PATCH', { status: 'suspended' }], ['DELETE']]) assert.equal((await who.send(method, path, body)).status, 404);

    const activeOnes = async () => (await db.select({ id: userProfile.userId }).from(userProfile).where(and(eq(userProfile.role, 'super_admin'), eq(userProfile.status, 'active')))).map(({ id }) => id);
    const [{ n: strangers }] = await db.select({ n: count() }).from(userProfile).where(and(eq(userProfile.role, 'super_admin'), notInArray(userProfile.userId, [idOf(superAdmin), second])));
    // With other Super Admins on this branch these two would not be the last ones.
    if (strangers === 0) {
      // Real requests at the same moment, in separate database connections.
      for (let round = 0; round < 3; round++) {
        const replies = await Promise.all([superAdmin.send('PATCH', path, { status: 'suspended' }), secondAdmin.send('PATCH', first, { status: 'suspended' })]);
        assert.equal(replies.filter(({ status }) => status === 200).length, 1, `round ${round}: ${replies.map(({ status, code }) => `${status} ${code}`)}`);
        const left = await activeOnes();
        assert.equal(left.length, 1);
        const [stays, gone, goneWho] = left[0] === second ? [secondAdmin, first, superAdmin] : [superAdmin, path, secondAdmin];
        assert.equal(await where(goneWho, '/admin'), '/account');
        for (const [method, body] of [['PATCH', { status: 'suspended' }], ['DELETE']]) assert.equal((await stays.send(method, gone === path ? first : path, body)).code, 'CONFLICT', 'the last one stays');
        ok(await stays.send('PATCH', gone, { status: 'active' }));
      }
    }
    ok(await secondAdmin.send('POST', '/api/invitations', { name: 'Dummy Staff', email: emails[emails.push(`dummy-${newPassword().toLowerCase()}@example.com`) - 1], collegeId: a, permissions: [] }));
    ok(await superAdmin.send('DELETE', path));
    assert.equal(await where(secondAdmin, '/admin'), '/account');
    const log = await db.select({ action: auditLog.action, actor: auditLog.actorUserId, details: auditLog.details }).from(auditLog).where(or(eq(auditLog.actorUserId, second), eq(auditLog.targetUserId, second))).orderBy(asc(auditLog.id));
    assert.deepEqual([log[0].action, log.at(-1).action, log.at(-1).details], ['invitation.accept', 'user.remove', { role: 'super_admin' }]);
    assert(log.some(({ action, actor }) => action === 'invitation.create' && actor === second), 'the log still says what a removed Super Admin did');
    return strangers === 0 ? '3 rounds at the same moment' : `${strangers} other Super Admins on this branch, so the last one was not tried`;
  });

  await check('staff and administrators: only a password login on our own site counts', async () => {
    await Promise.all([[staff, '/staff'], [superAdmin, '/admin']].map(async ([who, home]) => {
      // A real session of the same person that did not come from our password login, like one from Google or GitHub.
      const jar = await logInAtNeon(who);
      const outside = browser(jar);
      assert.equal(await where(outside, home), '/account');
      assert((await outside.open('/account')).text.includes('Use your password to log in'));
      assert.equal((await outside.send('POST', '/api/invitations', { name: 'Dummy Staff', email: 'x@example.com', permissions: [] })).code, 'ACCOUNT_BLOCKED');
      // The signed note of another session does not help.
      const note = [...who.jar].find(([name]) => name.includes('password-login'));
      assert(note, 'a password login leaves a note');
      assert.equal(await where(browser(new Map([...jar, note])), home), '/account');
      // Removing other logins ends every session, also this one and the real one.
      ok(await outside.act('remove-logins'));
      assert.deepEqual([await where(outside, home), await where(who, home)], ['/login', '/login']);
      await logIn(who);
      assert.equal(await where(who, home), 200);
    }));
    assert(!/google|github/i.test((await browser().open('/invite')).text.replace(/<script[\s\S]*?<\/script>|<link[^>]*>/g, '')), 'an invitation offers another login');
  });

  await Promise.all([
    check('logout ends the session, also for a copied cookie', async () => {
      const copy = other.copy();
      assert.equal((await copy.send('GET', '/api/attempts')).status, 200);
      ok(await other.act('sign-out'));
      assert.equal(await where(other, '/dashboard'), '/login');
      assert.equal((await copy.send('GET', '/api/attempts')).status, 401);
      assert.equal(await where(copy, '/dashboard'), '/login');
    }),
    check('suspending a college stops its people at once', async () => {
      ok(await superAdmin.send('PATCH', `/api/colleges/${b}`, { status: 'suspended' }));
      assert.equal(await where(staffB, '/staff'), '/account');
      assert((await staffB.open('/account')).text.includes('Your college is suspended'));
    }),
    check('requests from another site are refused', async () => {
      for (const path of ['/api/auth/sign-in', '/api/profile', '/api/colleges', '/api/invitations']) assert.equal((await superAdmin.send(path === '/api/profile' ? 'PUT' : 'POST', path, {}, { origin: 'https://other.example' })).code, 'FORBIDDEN_ORIGIN');
    }),
  ]);

  await check('no page shows a secret', async () => {
    const texts = await Promise.all([[browser(), '/login'], [browser(), '/signup'], [superAdmin, '/admin'], [superAdmin, `/admin/colleges/${a}`], [superAdmin, '/admin/students'], [staff, '/staff']].map(async ([who, path]) => (await who.open(path)).text));
    const secrets = [process.env.NEON_AUTH_COOKIE_SECRET, new URL(process.env.DATABASE_URL).password, new URL(process.env.DATABASE_URL).hostname, new URL(process.env.NEON_AUTH_BASE_URL).hostname, 'session_token'];
    for (const text of texts) for (const secret of secrets) assert(!text.includes(secret));
  });
} finally {
  await finish();
}
