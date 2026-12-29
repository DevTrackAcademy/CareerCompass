/** Registration of students stays closed while the consent notice is a draft. The real one is approved, so this file uses a pretend draft. */
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as authRoute from '../../src/app/api/auth/[action]/route.js';
import * as consentRoute from '../../src/app/api/consent/route.js';
import * as acceptRoute from '../../src/app/api/invitations/accept/route.js';
import * as profileRoute from '../../src/app/api/profile/route.js';
import { neonUser, studentConsent, userProfile } from '../../src/server/db/schema/index.js';
import { NOTICES, onboardingOpen, TERMS_VERSION } from '../../src/server/people/consent.js';
import { createInvitation } from '../../src/server/people/invitations.js';
import { parseInvitation } from '../../src/server/people/requests.js';
import { browser } from './browser.js';
import { startNeonAuth } from './fake-neon-auth.js';
import { addCollege, addUser, createDatabase, newPhone } from './helpers.js';

vi.mock('../../src/server/people/notices.js', () => ({ NOTICES: { 'draft-2099-01-01': 'A draft.' }, TERMS_VERSION: 'draft-2099-01-01' }));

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
const DETAILS = { name: 'Test Person', unlistedCollegeName: 'My College', course: 'B.Tech', department: 'CSE', yearOfStudy: 1, graduationYear: 2030 };
/** A student who is logged in. */
async function person(values) {
  const userId = await addUser(db, values);
  const who = browser(await neon.cookieFor(userId, { kind: 'code' }));
  return {
    ...who, userId,
    accept: () => who.send(consentRoute.POST, { body: { version: TERMS_VERSION } }),
    save: (body) => who.send(profileRoute.PUT, { method: 'PUT', body: { ...DETAILS, phoneNumber: newPhone(), ...body } }),
  };
}
const consents = (userId) => db.select().from(studentConsent).where(eq(studentConsent.userId, userId));

describe('registration of real students with a draft notice', () => {
  const act = (who, action, body) => who.send(authRoute.POST, { params: { action }, body });
  const closed = { status: 503, code: 'REGISTRATION_CLOSED' };
  const close = () => vi.stubEnv('ASSESSMENT_MODE', '');

  it('stays closed with a draft notice, and opens only with an approved one or in the demonstration', () => {
    const open = (mode, version) => { vi.stubEnv('ASSESSMENT_MODE', mode); return onboardingOpen(version); };
    expect(['', undefined, 'student', 'Demonstration', 'beta'].map((mode) => open(mode))).toEqual([false, false, false, false, false]);
    expect(open('', '2099-01-01')).toBe(true);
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
