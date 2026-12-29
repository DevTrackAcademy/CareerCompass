/**
 * Google or GitHub login with a REAL dummy account, on the branch in .env.local. A person logs in at Google or GitHub in
 * their own browser; this program says what to do, and checks the database and the application after each step:
 *
 *   npm run build && npm start               in one terminal
 *   node tests/e2e/oauth.mjs google          in another, or: github
 *
 * GitHub must be set up first, and Google should be, so that "Cancel" returns to our site: see set-up-login.mjs.
 *
 * Use an account that has no DevTrack account on "dev" yet. Its DevTrack account is deleted at the end. Never type a
 * password here: only the email address and the codes that arrive there. More about the protection: see live.mjs.
 */
import assert from 'node:assert/strict';
import { createInterface } from 'node:readline/promises';
import { and, asc, eq } from 'drizzle-orm';
import { PERMISSION_IDS } from '../../src/lib/roles.js';
import { college, neonAccount, neonSession, neonUser, studentProfile, userProfile } from '../../src/server/db/schema/index.js';
import { createInvitation } from '../../src/server/people/invitations.js';
import { parseInvitation } from '../../src/server/people/requests.js';
import { atNeon, browser, check, close, collegeIds, db, deletePeople, emails, finish, isOwnApp, logIn, newCollegeName, newPassword, ok, SITE, toProvider, where } from './live.mjs';

const [provider] = process.argv.slice(2);
const NAME = { google: 'Google', github: 'GitHub' }[provider];
if (!NAME) {
  console.error('Usage: node tests/e2e/oauth.mjs google|github');
  await close();
  process.exit(1);
}
const visitor = browser();
const start = await visitor.act('social', { provider }).catch(() => null);
if (start?.status !== 200) {
  console.error(!start ? `Nothing answers at ${SITE}. Start the application first.` : `${NAME} is not set up on "dev". Run this first: node tests/e2e/set-up-login.mjs ${provider}`);
  await close();
  process.exit(1);
}
const ownApp = isOwnApp((await toProvider(start.json.url)).page);
const terminal = createInterface({ input: process.stdin, output: process.stdout });
const say = (text) => console.log(`\n>>> ${text}`);
const ask = async (question) => (await terminal.question(`\n>>> ${question} `)).trim();
const askCode = () => ask(`Type the 6-digit code from the newest email to ${email}:`);
const sees = async (text) => assert.match(await ask(`${text} (y/n)`), /^y/i, 'you did not see what was expected');

const loginsOf = async (userId) => (await db.select({ provider: neonAccount.providerId }).from(neonAccount).where(eq(neonAccount.userId, userId)).orderBy(asc(neonAccount.providerId))).map((row) => row.provider);
const sessionsOf = async (userId) => (await db.select({ id: neonSession.id }).from(neonSession).where(eq(neonSession.userId, userId))).map(({ id }) => id);
const usersNow = () => db.select({ id: neonUser.id, emailVerified: neonUser.emailVerified }).from(neonUser).where(eq(neonUser.email, email));
/** Waits until `read` returns something. The person has 10 minutes for each step. */
async function waitFor(read) {
  for (const end = Date.now() + 600_000; Date.now() < end; await new Promise((resolve) => setTimeout(resolve, 2000))) {
    const found = await read();
    if (found) return found;
  }
  throw new Error('nothing happened within 10 minutes');
}
/** Waits for a new login through the provider. Returns the person's ID. */
async function waitForLogin(before = []) {
  return waitFor(async () => {
    const [user] = await usersNow();
    if (!user || !(await loginsOf(user.id)).includes(provider)) return null;
    return (await sessionsOf(user.id)).some((id) => !before.includes(id)) ? user.id : null;
  });
}
const step = async (name, work) => { if (!(await check(name, work))) throw new Error('stopped'); };

const email = (await ask(`Email address of your dummy ${NAME} account:`)).toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || (await usersNow()).length) {
  console.error('This is not an email address, or it already has an account on "dev". Nothing was changed.');
  await close();
  process.exit(1);
}
emails.push(email);
/** This program as the same person: a browser of its own that logs in with a password. */
const me = { ...browser(), email, password: newPassword() };
/** As a student: with a code, which the person reads from the email. */
async function codeLogIn() {
  ok(await me.act('send-login-code', { email }));
  ok(await me.act('sign-in-code', { email, code: await askCode() }));
}
const both = ['credential', provider].sort();
let id;

try {
  await step(`cancelling at ${NAME} leaves nothing behind`, async () => {
    say(`Open ${SITE}/login in a private window and choose ${NAME}. Log in there if it asks, but do NOT allow the access: press "Cancel".${ownApp ? '' : '\n    You will see a page of Neon with "Code not found". Press the Back button of the browser until you see our login page.'}`);
    await sees('Do you see the login page with "The login was cancelled or not finished"?');
    assert.deepEqual(await usersNow(), [], 'no account may be left');
    return ownApp ? undefined : `with Neon's shared credentials. Set up your own Google app, then "Cancel" comes back by itself`;
  });

  await step('an email that a stranger registered, but never confirmed, is not joined', async () => {
    assert.equal((await atNeon('sign-up/email', { name: 'Dummy Stranger', email, password: me.password })).status, 200);
    say(`Open ${SITE}/login in a private window. Choose ${NAME} and log in as ${email}.\n    Ignore the email with a code. You should come back to the login page with a message.`);
    await sees('Do you see "This email already has an account"?');
    const [user] = await usersNow();
    assert.deepEqual([user.emailVerified, await loginsOf(user.id), await sessionsOf(user.id)], [false, ['credential'], []]);
    await deletePeople([email]);
  });

  await step(`a new student registers with ${NAME}`, async () => {
    say(`Choose ${NAME} on ${SITE}/login again.`);
    id = await waitForLogin();
    const users = await usersNow();
    assert.deepEqual(users, [{ id, emailVerified: true }]);
    assert.deepEqual(await loginsOf(id), [provider]);
    assert.equal((await db.select().from(userProfile).where(eq(userProfile.userId, id))).length, 0);
    say('Fill in the form with invented details and save it.');
    await waitFor(async () => (await db.select({ id: studentProfile.userId }).from(studentProfile).where(eq(studentProfile.userId, id))).length > 0);
    const [profile] = await db.select({ role: userProfile.role, status: userProfile.status }).from(userProfile).where(eq(userProfile.userId, id));
    assert.deepEqual(profile, { role: 'student', status: 'active' });
    await sees('Do you see your dashboard?');
  });

  await step('the second login opens the same account', async () => {
    const before = await sessionsOf(id);
    say(`Log out. Then log in with ${NAME} again.`);
    assert.equal(await waitForLogin(before), id);
    await sees('Do you see your dashboard, and not the form?');
    assert.equal((await usersNow()).length, 1);
    assert(!(await sessionsOf(id)).some((session) => before.includes(session)), 'the first session ended with the logout');
  });

  await step('linking: a password is added to the same account', async () => {
    ok(await me.act('request-reset', { email }));
    ok(await me.act('reset-password', { email, code: await askCode(), password: me.password }));
    assert.deepEqual(await sessionsOf(id), [], 'a new password ends every session');
    await logIn(me);
    assert.equal(await where(me, '/dashboard'), '/account', 'a password does not open a student account');
    await codeLogIn();
    assert.equal(await where(me, '/dashboard'), 200);
    assert.deepEqual([(await usersNow()).map((user) => user.id), await loginsOf(id)], [[id], both]);
  });

  await step(`unlinking: ${NAME} is removed, every session ends, a code still works`, async () => {
    ok(await me.act('remove-logins'));
    assert.deepEqual([await loginsOf(id), await sessionsOf(id)], [['credential'], []]);
    assert.equal(await where(me, '/dashboard'), '/login');
    await codeLogIn();
    assert.equal(await where(me, '/dashboard'), 200);
  });

  await step(`linking: ${NAME} joins the confirmed account with the same email`, async () => {
    say(`Log in with ${NAME} once more. Reload ${SITE}/login first.`);
    assert.equal(await waitForLogin(await sessionsOf(id)), id);
    assert.deepEqual([(await usersNow()).length, await loginsOf(id)], [1, both]);
    await sees('Do you see "Use a code to log in"? This account has a password now, so it opens only with a code.');
  });

  await step(`an administrator cannot use ${NAME}`, async () => {
    await deletePeople([email]);
    const { link } = await createInvitation(db, { actor: null, input: parseInvitation({ role: 'super_admin', name: 'Dummy Super Admin', email }) });
    me.password = newPassword();
    ok(await me.act('sign-up', { name: 'Dummy Super Admin', email, password: me.password, token: link.split('#')[1] }));
    ok(await me.act('verify-email', { email, code: await askCode() }));
    assert.equal(ok(await me.send('POST', '/api/invitations/accept', { token: link.split('#')[1], password: me.password })).role, 'super_admin');
    assert.equal(await where(me, '/admin'), 200);
    [{ id }] = await usersNow();
    say(`This email now belongs to an administrator. Reload ${SITE}/login and log in with ${NAME}.`);
    await waitForLogin(await sessionsOf(id));
    await sees('Do you see "Use your password to log in", and no administrator page?');
    assert.equal(await where(me, '/admin'), '/account', 'the account stays closed while the other login is there');
  });

  await step(`a staff member cannot use ${NAME}`, async () => {
    const become = (values) => db.update(userProfile).set(values).where(eq(userProfile.userId, id));
    const [{ collegeId }] = await db.insert(college).values({ name: newCollegeName(), city: 'Pune' }).returning({ collegeId: college.id });
    collegeIds.push(collegeId);
    await become({ role: 'staff', collegeId, collegeStatus: 'approved', permissions: PERMISSION_IDS });
    say(`The same account now belongs to a staff member. Open ${SITE}/staff in the same private window.`);
    await sees('Do you still see "Use your password to log in", and no staff page?');
    assert.equal(await where(me, '/staff'), '/account');
    await become({ role: 'super_admin', collegeId: null, collegeStatus: null, permissions: [] });
  });

  await step(`a ${NAME} session stays useless after ${NAME} is removed`, async () => {
    // Removed at Neon directly, so the session in the person's browser goes on.
    const [{ accountId }] = await db.select({ accountId: neonAccount.id }).from(neonAccount).where(and(eq(neonAccount.userId, id), eq(neonAccount.providerId, provider)));
    const cookie = [...me.jar].map(([name, value]) => `${name}=${value}`).join('; ');
    const removed = await fetch(`${process.env.NEON_AUTH_BASE_URL}/unlink-account`, { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE, cookie }, body: JSON.stringify({ accountId }) });
    assert.equal(removed.status, 200);
    assert.deepEqual(await loginsOf(id), ['credential']);
    assert.equal((await sessionsOf(id)).length, 2);
    say(`Open ${SITE}/admin in the same private window.`);
    await sees('Do you still see "Use your password to log in", and no administrator page?');
    assert.equal(await where(me, '/admin'), 200, 'the password login works again');
  });
} catch (error) {
  // The failed step has been printed.
  if (error.message !== 'stopped') throw error;
} finally {
  terminal.close();
  await finish();
}
