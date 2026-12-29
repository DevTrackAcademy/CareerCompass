/** Login, through the real routes and Neon's real SDK, with a stand-in for the Neon Auth service. */
import { randomUUID } from 'node:crypto';
import { validateSessionData } from '@neon/auth/server';
import { eq, sql } from 'drizzle-orm';
import { SignJWT } from 'jose';
import { NextRequest } from 'next/server.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as assessmentRoute from '../../src/app/api/assessment/route.js';
import * as authRoute from '../../src/app/api/auth/[action]/route.js';
import * as collegesRoute from '../../src/app/api/colleges/route.js';
import * as profileRoute from '../../src/app/api/profile/route.js';
import { proxy } from '../../src/proxy.js';
import { destinationOf, loadActor, problemOf } from '../../src/server/access.js';
import { neonUser, userProfile } from '../../src/server/db/schema/index.js';
import { TERMS_VERSION } from '../../src/server/people/consent.js';
import { browser } from './browser.js';
import { ORIGIN, startNeonAuth } from './fake-neon-auth.js';
import { addCollege, addUser, createDatabase, newPhone } from './helpers.js';

let client;
let db;
let neon;
beforeAll(async () => {
  process.env.ASSESSMENT_MODE = 'demonstration';
  ({ client, db } = await createDatabase());
  globalThis.__devtrackDb = { db };
  neon = startNeonAuth(client);
}, 60_000);
afterAll(async () => {
  delete globalThis.__devtrackDb;
  await client.close();
});

const password = 'correct horse battery';
const newEmail = () => `${randomUUID()}@example.com`;
const act = (who, action, body = {}, more) => who.send(authRoute.POST, { params: { action }, body, ...more });
const actorOf = (who) => loadActor(db, who.headers());
/** Opens a page as far as proxy.js. `to` is where the visitor is sent, and `cookie` is what the page would get. */
async function visit(who, path = '/dashboard') {
  const { headers, set } = await who.send((request) => proxy(new NextRequest(ORIGIN + path, { headers: request.headers })), { method: 'GET' });
  return { to: headers.get('location')?.replace(ORIGIN, '') ?? null, cookie: headers.get('x-middleware-request-cookie'), set };
}
const DETAILS = { name: 'New Student', phoneNumber: newPhone(), unlistedCollegeName: 'Some College', course: 'B.Tech', department: 'CSE', yearOfStudy: 1, graduationYear: 2030, acceptedVersion: TERMS_VERSION };

/** A new student after the first login with a code, but without a profile. */
async function registered(email = newEmail(), who = browser()) {
  expect((await act(who, 'send-login-code', { email })).status).toBe(200);
  expect((await act(who, 'sign-in-code', { email, code: neon.codeFor(email) })).status).toBe(200);
  return who;
}
/** A Super Admin, who has a password. */
async function admin() {
  const email = newEmail();
  await neon.addLogin(await addUser(db, { role: 'super_admin', email }), { password });
  return email;
}

describe('registration and login', () => {
  it('a student gets a code by email, which creates the account and logs in, and completes the profile', async () => {
    const who = browser();
    const email = newEmail();
    expect(await act(who, 'send-login-code', { email: email.toUpperCase() })).toMatchObject({ status: 200, body: {}, set: [] });
    expect(neon.sent.at(-1).body).toEqual({ email, type: 'sign-in' });
    expect(await act(who, 'sign-in-code', { email, code: '000000' })).toMatchObject({ status: 400, code: 'INVALID_OTP', set: [] });
    const code = neon.codeFor(email);
    const login = await act(who, 'sign-in-code', { email, code });
    expect(login).toMatchObject({ status: 200, body: {} });
    const session = login.set.find((line) => line.includes('session_token='));
    for (const rule of [/HttpOnly/i, /Secure/i, /SameSite=Lax/i, /Path=\//i]) expect(session).toMatch(rule);
    expect(login.text).not.toMatch(/token/i);
    expect((await act(browser(), 'sign-in-code', { email, code })).code).toBe('INVALID_OTP');

    expect(destinationOf(await actorOf(who))).toBe('/onboarding');
    expect(await who.send(assessmentRoute.GET, { method: 'GET' })).toMatchObject({ status: 403, code: 'PROFILE_INCOMPLETE' });
    expect((await who.send(profileRoute.PUT, { method: 'PUT', body: DETAILS })).status).toBe(200);
    expect(await actorOf(who)).toMatchObject({ role: 'student', email, name: 'New Student', collegeId: null });
    expect(destinationOf(await actorOf(who))).toBe('/dashboard');
    expect((await who.send(assessmentRoute.GET, { method: 'GET' })).status).toBe(200);
  });

  it('the next code opens the same account', async () => {
    const email = newEmail();
    const [first, second] = [await registered(email), await registered(email.toUpperCase())];
    expect((await actorOf(second)).userId).toBe((await actorOf(first)).userId);
    expect(await db.select().from(neonUser).where(eq(neonUser.email, email))).toHaveLength(1);
  });

  it('students cannot register with a password', async () => {
    const before = neon.sent.length;
    expect((await act(browser(), 'sign-up', { name: 'New Student', email: newEmail(), password })).code).toBe('LOGIN_REFUSED');
    expect(neon.sent).toHaveLength(before);
  });

  it('a stranger who registered the email first, with a password, never gets into the account', async () => {
    const email = newEmail();
    await neon.direct('sign-up/email', { name: 'Stranger', email, password });
    const owner = await registered(email);
    expect(problemOf(await actorOf(owner))).toBe('PROFILE_INCOMPLETE');
    // The real Neon refuses the stranger's password from here on. This stand-in accepts it, to test our own rule.
    const stranger = browser();
    const enters = async () => {
      expect((await act(stranger, 'sign-in', { email, password })).status).toBe(200);
      const { token } = await neon.direct('sign-in/email', { email, password });
      for (const who of [stranger, browser(`__Secure-neon-auth.session_token=${token}`)]) {
        expect(problemOf(await actorOf(who))).toBe('CODE_ONLY');
        expect(destinationOf(await actorOf(who))).toBe('/account');
        expect(await who.send(profileRoute.PUT, { method: 'PUT', body: DETAILS })).toMatchObject({ status: 403, code: 'ACCOUNT_BLOCKED' });
        expect((await who.send(assessmentRoute.GET, { method: 'GET' })).status).toBe(403);
      }
    };
    await enters();
    expect((await owner.send(profileRoute.PUT, { method: 'PUT', body: { ...DETAILS, phoneNumber: newPhone() } })).status).toBe(200);
    await enters();
    expect(problemOf(await actorOf(owner))).toBeNull();
  });

  it('a code never opens a staff or administrator account', async () => {
    const who = await registered(await admin());
    expect(await actorOf(who)).toMatchObject({ role: 'super_admin' });
    expect(problemOf(await actorOf(who))).toBe('PASSWORD_ONLY');
    expect((await who.send(collegesRoute.POST, { body: { name: 'College', city: 'Pune' } })).code).toBe('ACCOUNT_BLOCKED');
  });

  it('a wrong password and an unknown email give the same answer', async () => {
    const email = await admin();
    const [wrong, unknown] = [await act(browser(), 'sign-in', { email, password: 'wrong password' }), await act(browser(), 'sign-in', { email: newEmail(), password })];
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.status).toBe(unknown.status);
  });

  it('one address gets at most three emails a minute, of all kinds together', async () => {
    const [email, before] = [newEmail(), neon.sent.length];
    const replies = [];
    for (const [action, address] of [['send-login-code', email], ['request-reset', email.toUpperCase()], ['send-code', email], ['send-login-code', email], ['request-reset', ` ${email}`]]) replies.push(await act(browser(), action, { email: address }));
    expect(replies.map(({ status }) => status)).toEqual([200, 200, 200, 429, 429]);
    expect(replies.at(-1)).toMatchObject({ code: 'RATE_LIMITED' });
    expect(neon.sent).toHaveLength(before + 3);
    // Others are not held up.
    expect((await act(browser(), 'send-login-code', { email: newEmail() })).status).toBe(200);
  });

  it('the server chooses every setting: unknown fields, actions and other sites are refused', async () => {
    const before = neon.sent.length;
    const account = { name: 'New Student', email: newEmail(), password };
    for (const extra of [{ role: 'super_admin' }, { emailVerified: true }, { collegeId: randomUUID() }, { callbackURL: 'https://other.example' }]) expect((await act(browser(), 'sign-up', { ...account, ...extra })).status).toBe(400);
    expect((await act(browser(), 'sign-in', { email: account.email, password, rememberMe: false })).status).toBe(400);
    expect((await act(browser(), 'send-login-code', { email: account.email, type: 'forget-password' })).status).toBe(400);
    expect((await act(browser(), 'sign-in-code', { email: account.email, code: '123456', name: 'x' })).status).toBe(400);
    for (const action of ['admin', 'organization', 'phone-number', 'delete-user', 'get-session', '__proto__', 'constructor']) expect((await act(browser(), action)).status).toBe(404);
    expect((await act(browser(), 'sign-up', account, { headers: { origin: 'https://other.example' } })).code).toBe('FORBIDDEN_ORIGIN');
    expect((await act(browser(), 'social', { provider: 'microsoft' })).status).toBe(400);
    expect(neon.sent).toHaveLength(before);
  });
});

describe('sessions', () => {
  // After the first page the browser also holds a signed copy of the session. Alone, it would be believed for up to 5 minutes.
  const hasSignedCopy = async (who) => {
    expect((await visit(who)).to).toBeNull();
    expect(who.cookie()).toContain('local.session_data=');
  };

  it('logging out ends the session, also for a copied cookie', async () => {
    const who = await registered();
    await hasSignedCopy(who);
    const copied = browser(who.cookie());
    expect(await actorOf(copied)).not.toBeNull();
    expect((await act(who, 'sign-out')).status).toBe(200);
    expect(who.cookie()).not.toMatch(/session_token|session_data/);
    expect(await actorOf(who)).toBeNull();
    expect(await actorOf(copied)).toBeNull();
    expect(await copied.send(assessmentRoute.GET, { method: 'GET' })).toMatchObject({ status: 401, code: 'UNAUTHENTICATED' });
  });

  it('an expired session no longer works, even with a fresh signed copy', async () => {
    const who = await registered();
    await hasSignedCopy(who);
    const { userId } = await actorOf(who);
    await db.execute(sql`update neon_auth.session set "expiresAt" = now() - interval '1 second' where "userId" = ${userId}`);
    expect(await actorOf(who)).toBeNull();
    expect((await who.send(assessmentRoute.GET, { method: 'GET' })).status).toBe(401);
  });

  it('a changed or invented cookie is worth nothing', async () => {
    const [token] = (await registered()).cookie().split('; ').filter((pair) => pair.includes('session_token='));
    expect(await actorOf(browser(token))).not.toBeNull();
    for (const cookie of [`${token.slice(0, -3)}abc`, '__Secure-neon-auth.session_token=x', '__Secure-neon-auth.session_token=x; __Secure-neon-auth.local.session_data=eyJhbGciOiJub25lIn0.e30.']) expect(await actorOf(browser(cookie))).toBeNull();
  });

  it('a signed copy that names the session of someone else is worth nothing without our signature', async () => {
    const victim = await registered();
    await hasSignedCopy(victim);
    const copy = (who) => /local\.session_data=([^;]*)/.exec(who.cookie())[1];
    const { payload } = await validateSessionData(copy(victim), process.env.NEON_AUTH_COOKIE_SECRET);
    const sign = (secret) => new SignJWT(payload).setProtectedHeader({ alg: 'HS256' }).setExpirationTime('5m').sign(new TextEncoder().encode(secret));
    const holding = async (value) => actorOf(browser(`__Secure-neon-auth.session_token=x; __Secure-neon-auth.local.session_data=${value}`));
    // The same content opens the account with our signature, so it is the signature that counts below.
    expect(await holding(await sign(process.env.NEON_AUTH_COOKIE_SECRET))).not.toBeNull();
    const [head, body, signature] = copy(victim).split('.');
    const none = Buffer.from('{"alg":"none"}').toString('base64url');
    for (const forged of [await sign('another-secret-of-more-than-32-characters'), `${head}.${body}.`, `${none}.${body}.`, `${none}.${body}.${signature}`]) expect(await holding(forged)).toBeNull();
  });

  it('Neon is asked once, and then not again for five minutes', async () => {
    const who = await registered();
    const before = neon.gets.length;
    const { set, cookie } = await visit(who);
    expect(set.find((line) => line.includes('local.session_data='))).toMatch(/Max-Age=(299|300);.*HttpOnly.*Secure.*SameSite=Lax/);
    // The page behind proxy.js already gets the new copy, and so do the next requests.
    expect(await loadActor(db, new Headers({ cookie }))).not.toBeNull();
    expect(await actorOf(who)).not.toBeNull();
    expect((await visit(who)).set).toEqual([]);
    expect(neon.gets).toHaveLength(before + 1);
  });

  it('a new login replaces the signed copy of the person before', async () => {
    const [who, email] = [await registered(), newEmail()];
    await registered(email);
    await hasSignedCopy(who);
    await registered(email, who);
    expect((await actorOf(who)).email).toBe(email);
  });

  it('proxy.js sends visitors without a login to the login page', async () => {
    for (const path of ['/dashboard', '/admin', '/admin/colleges/1', '/staff', '/profile', '/survey/intro']) {
      const response = await proxy(new NextRequest(`${ORIGIN}${path}`));
      expect(new URL(response.headers.get('location')).pathname).toBe('/login');
    }
    // API routes answer for themselves.
    expect((await proxy(new NextRequest(`${ORIGIN}/api/attempts`))).headers.get('location')).toBeNull();
    // The login page explains the reason for a login that did not work.
    expect((await visit(browser(), '/dashboard?error=state_mismatch')).to).toBe('/login?error=state_mismatch');
  });

  it('nobody is sent to the login page because Neon Auth is out of reach', async () => {
    const who = await registered();
    neon.fail(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } }));
    expect(await visit(who)).toMatchObject({ to: null, set: [] });
    await expect(actorOf(who)).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    neon.fail(null);
    expect((await visit(who)).to).toBeNull();
  });
});

describe('how long a login lasts', () => {
  const hoursLeft = async (userId) => {
    const { rows } = await db.execute(sql`select extract(epoch from "expiresAt" - now())::float / 3600 as h from neon_auth.session where "userId" = ${userId}`);
    return Math.round(rows[0].h);
  };
  const setSession = (userId, change) => db.execute(sql`update neon_auth.session set ${change} where "userId" = ${userId}`);
  const tokenLine = (set) => set.find((line) => line.includes('session_token='));

  it('a normal login goes on for seven more days, in the database and in the browser', async () => {
    const who = await registered();
    const { userId } = await actorOf(who);
    await setSession(userId, sql`"expiresAt" = now() + interval '6 days 1 hour'`);
    expect(tokenLine((await visit(who)).set)).toBeUndefined();
    expect(await hoursLeft(userId)).toBe(145);

    // Used again more than a day after the last renewal.
    const later = browser(who.cookie().replace(/; __Secure-neon-auth\.local\.session_data=[^;]*/, ''));
    await setSession(userId, sql`"expiresAt" = now() + interval '2 days'`);
    const line = tokenLine((await visit(later)).set);
    expect(line).toMatch(/Max-Age=604800;.*HttpOnly.*Secure.*SameSite=Lax/);
    expect(line).not.toMatch(/Partitioned|SameSite=None/);
    expect(await hoursLeft(userId)).toBe(168);
  });

  it('is renewed only where the browser can get the new cookie', async () => {
    const userId = await addUser(db);
    const who = browser(await neon.cookieFor(userId));
    await setSession(userId, sql`"expiresAt" = now() + interval '2 days'`);
    expect(await actorOf(who)).not.toBeNull();
    expect((await who.send(assessmentRoute.GET, { method: 'GET' })).status).toBe(200);
    expect(await hoursLeft(userId)).toBe(48);
    expect(tokenLine((await visit(who, '/api/assessment')).set)).toBeDefined();
    expect(await hoursLeft(userId)).toBe(168);
  });

  it('a short login is never made longer, whatever its owner does', async () => {
    const userId = await addUser(db);
    const cookies = await neon.shortCookieFor(userId);
    // Each time with only Neon's cookies, as when the signed copy has ended.
    const everything = {
      page: (who) => visit(who),
      'API behind proxy.js': (who) => visit(who, '/api/attempts'),
      'page without proxy.js': (who) => actorOf(who),
      API: (who) => who.send(assessmentRoute.GET, { method: 'GET' }),
      'new name': (who) => who.send(profileRoute.PUT, { method: 'PUT', body: { ...DETAILS, phoneNumber: newPhone() } }),
      'return from Google without a login': (who) => visit(who, '/dashboard?neon_auth_session_verifier=x'),
      'return from Google with a used code': (who) => visit(browser(`${who.cookie()}; __Secure-neon-auth.session_challange=x`), '/dashboard?neon_auth_session_verifier=x'),
    };
    for (const [name, run] of Object.entries(everything)) {
      const who = browser(cookies);
      await run(who);
      expect([name, await hoursLeft(userId)]).toEqual([name, 24]);
    }
    expect(neon.gets.filter((cookie) => cookie.includes(cookies.split('; ')[0]) && !cookie.includes('dont_remember'))).toEqual([]);

    const who = browser(cookies);
    await visit(who);
    expect(who.cookie()).toContain('dont_remember=');
    await setSession(userId, sql`"expiresAt" = now() + interval '1 minute'`);
    // The signed copy never outlives the session.
    const { set } = await visit(browser(cookies));
    expect(Number(/Max-Age=(\d+)/.exec(set.find((line) => line.includes('session_data=')))[1])).toBeLessThanOrEqual(60);

    await setSession(userId, sql`"expiresAt" = now() - interval '1 second'`);
    expect((await who.send(assessmentRoute.GET, { method: 'GET' })).code).toBe('UNAUTHENTICATED');
    const late = browser(cookies);
    expect((await visit(late)).to).toBe('/login');
    expect(late.cookie()).toBe('');
  });

  it('a session that a Neon administrator opened as someone else ends an hour after its start', async () => {
    const userId = await addUser(db);
    const who = browser(await neon.cookieFor(userId));
    // Renewed for seven days at Neon directly.
    await setSession(userId, sql`"impersonatedBy" = 'someone', "createdAt" = now() - interval '59 minutes'`);
    expect(await actorOf(who)).toMatchObject({ userId });
    await setSession(userId, sql`"createdAt" = now() - interval '61 minutes'`);
    expect(await actorOf(who)).toBeNull();
    expect((await who.send(assessmentRoute.GET, { method: 'GET' })).status).toBe(401);
    // Any other session may be older.
    await setSession(userId, sql`"impersonatedBy" = null`);
    expect(await actorOf(who)).not.toBeNull();
  });
});

describe('forgotten password', () => {
  it('a code sets a new password and ends every session', async () => {
    const email = await admin();
    const who = browser();
    expect((await act(who, 'sign-in', { email, password })).status).toBe(200);
    const visitor = browser();
    expect((await act(visitor, 'request-reset', { email })).status).toBe(200);
    const code = neon.codeFor(email);
    expect((await act(visitor, 'reset-password', { email, code, password: 'short' })).code).toBe('PASSWORD_TOO_SHORT');
    expect((await act(visitor, 'reset-password', { email, code: '000000', password: 'a new password' })).code).toBe('INVALID_OTP');
    expect((await act(visitor, 'reset-password', { email, code, password: 'a new password' })).status).toBe(200);
    expect(await actorOf(who)).toBeNull();
    expect((await act(visitor, 'reset-password', { email, code, password: 'used code again' })).code).toBe('INVALID_OTP');
    expect((await act(visitor, 'sign-in', { email, password })).code).toBe('INVALID_EMAIL_OR_PASSWORD');
    expect((await act(visitor, 'sign-in', { email, password: 'a new password' })).status).toBe(200);
  });

  it('says the same for an unknown email', async () => {
    expect(await act(browser(), 'request-reset', { email: newEmail() })).toMatchObject({ status: 200, body: {} });
  });
});

describe('Google and GitHub', () => {
  it('the return address is always our own dashboard', async () => {
    const reply = await act(browser(), 'social', { provider: 'google' });
    expect(reply.status).toBe(200);
    expect(neon.sent.at(-1).body).toEqual({ provider: 'google', callbackURL: `${ORIGIN}/dashboard`, errorCallbackURL: `${ORIGIN}/login` });
  });

  it('the return from Google becomes a session, and the code leaves the address', async () => {
    const userId = await addUser(db);
    const who = browser('__Secure-neon-auth.session_challenge=x');
    const { to, set } = await visit(who, `/dashboard?neon_auth_session_verifier=${userId}`);
    expect(to).toBe('/dashboard');
    expect(set.join()).toContain('session_token=');
    expect(await actorOf(who)).toMatchObject({ userId, role: 'student' });
  });

  it('a login that is not set up gives a clear message', async () => {
    expect(await act(browser(), 'social', { provider: 'github' })).toMatchObject({ status: 400, code: 'LOGIN_REFUSED', body: { error: { message: expect.stringContaining('not available yet') } } });
  });

  it('two login methods are one person with one profile', async () => {
    const userId = await addUser(db);
    await neon.addLogin(userId, { password });
    await neon.addLogin(userId, { provider: 'google' });
    const actor = await actorOf(browser(await neon.cookieFor(userId, { kind: 'code' })));
    expect(actor).toMatchObject({ userId, role: 'student', otherLogins: ['google'] });
    expect(problemOf(actor)).toBeNull();
    expect(await db.select().from(userProfile).where(eq(userProfile.userId, userId))).toHaveLength(1);
  });

  it('is refused for staff and administrators until it is removed', async () => {
    const collegeId = await addCollege(db);
    for (const person of [{ role: 'super_admin' }, { role: 'staff', collegeId }]) {
      const userId = await addUser(db, person);
      await neon.addLogin(userId, { password });
      await neon.addLogin(userId, { provider: 'github' });
      await neon.addLogin(userId, { provider: 'google' });
      const [who, viaGoogle] = [browser(await neon.cookieFor(userId)), browser(await neon.cookieFor(userId, { kind: null }))];
      for (const visitor of [who, viaGoogle]) {
        expect(problemOf(await actorOf(visitor))).toBe('PASSWORD_ONLY');
        expect(destinationOf(await actorOf(visitor))).toBe('/account');
      }
      expect((await act(who, 'remove-logins')).status).toBe(200);
      // Every session has ended, and nothing of the login is left in the browser.
      expect([await actorOf(who), await actorOf(viaGoogle)]).toEqual([null, null]);
      expect(who.cookie()).not.toMatch(/session_token|password-login/);
      const { email } = (await db.select().from(neonUser).where(eq(neonUser.id, userId)))[0];
      expect((await act(who, 'sign-in', { email, password })).status).toBe(200);
      expect(await actorOf(who)).toMatchObject({ userId, otherLogins: [] });
      expect(problemOf(await actorOf(who))).toBeNull();
    }
  });

  it('a session that did not begin with a password never opens a staff or administrator account', async () => {
    const collegeId = await addCollege(db);
    for (const person of [{ role: 'super_admin' }, { role: 'staff', collegeId }]) {
      const userId = await addUser(db, person);
      await neon.addLogin(userId, { password });
      // Nothing is linked any more, for example because the Google login was removed at Neon directly.
      const cookie = await neon.cookieFor(userId, { kind: null });
      const other = await neon.cookieFor(userId);
      const note = other.split('; ').find((pair) => pair.includes('password-login'));
      for (const visitor of [browser(cookie), browser(`${cookie}; ${note}`), browser(`${cookie}; __Host-devtrack.password-login=`)]) {
        expect(problemOf(await actorOf(visitor))).toBe('PASSWORD_ONLY');
        expect(await visitor.send(collegesRoute.POST, { body: { name: 'College', city: 'Pune' } })).toMatchObject({ status: 403, code: 'ACCOUNT_BLOCKED' });
      }
      expect(problemOf(await actorOf(browser(other)))).toBeNull();
    }
  });

  it('students keep every login method', async () => {
    const userId = await addUser(db);
    await neon.addLogin(userId, { provider: 'google' });
    const who = browser(await neon.cookieFor(userId, { kind: null }));
    expect(problemOf(await actorOf(who))).toBeNull();
    // Without a password nothing is removed, or the student could not log in any more.
    for (const logins of [['google'], ['github', 'google']]) {
      if (logins.length > 1) await neon.addLogin(userId, { provider: 'github' });
      expect(await act(who, 'remove-logins')).toMatchObject({ status: 400, code: 'FAILED_TO_UNLINK_LAST_ACCOUNT' });
      expect(await actorOf(who)).toMatchObject({ otherLogins: logins });
    }
    expect((await act(browser(), 'remove-logins')).code).toBe('UNAUTHENTICATED');
  });
});
