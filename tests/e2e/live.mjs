/**
 * Shared by auth.mjs, neon.mjs, oauth.mjs and set-up-login.mjs, which use the REAL Neon Auth and database in .env.local.
 *
 * Importing this file stops at once unless the database is on a branch called "dev" and the site is on this computer.
 * The checks use invented people and delete them and their colleges at the end. The audit log cannot be deleted, by
 * design, so its entries stay, without names. Needs a signed-in Neon CLI (set NEON_PROFILE for another account).
 */
import assert from 'node:assert/strict';
import { exec } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { promisify } from 'node:util';
import { inArray } from 'drizzle-orm';
import { connect } from '../../src/server/db/client.js';
import { college, invitation, neonUser } from '../../src/server/db/schema/index.js';
import { TERMS_VERSION } from '../../src/server/people/consent.js';
import { openInbox } from './inbox.mjs';

process.loadEnvFile('.env.local');
export const SITE = new URL(process.env.APP_URL).origin;
const { projectId } = JSON.parse(readFileSync('.neon', 'utf8'));
const run = promisify(exec);
/** Runs the Neon CLI. The arguments are fixed words and IDs from Neon, never input from outside. */
const neon = async (command) => (await run(`neon ${command} --project-id ${projectId}`)).stdout;
const list = async (command) => JSON.parse(await neon(`${command} -o json`));

// Never on production: the branch is looked up, not assumed.
assert.equal(new URL(SITE).hostname, 'localhost', 'APP_URL must be this computer');
const endpoint = (url) => new URL(url).hostname.split('.')[0].replace('-pooler', '');
const [branches, computes] = await Promise.all([list('branches list'), list('postgres computes list --all-branches')]).catch((error) => {
  console.error(`The Neon CLI cannot open this project: ${String(error.stderr).trim()}\nChoose the right account first, for example with NEON_PROFILE. See the README.`);
  process.exit(1);
});
const branch = branches.find(({ id }) => id === computes.find((compute) => compute.id === endpoint(process.env.DATABASE_URL))?.branch_id);
assert.equal(branch?.name, 'dev', 'the database must be on the branch "dev"');
assert.equal(endpoint(process.env.NEON_AUTH_BASE_URL), endpoint(process.env.DATABASE_URL), 'Neon Auth and the database must be on the same branch');

export const { db, close } = connect();

/** Calls Neon's API for this branch. The body goes through standard input, so a secret in it is never part of a command. */
export async function neonApi(method, path, body) {
  const work = run(`neon api /projects/${projectId}/branches/${branch.id}${path} -X ${method}${body ? ' -d -' : ''}`);
  work.child.stdin.end(body ? JSON.stringify(body) : '');
  const { stdout } = await work;
  return stdout.trim() ? JSON.parse(stdout) : null;
}
/** Follows a Google or GitHub login, as a browser does, to the page of Google or GitHub. */
export async function toProvider(url) {
  const jar = new Map();
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  for (let hop = 0; hop < 5 && /neon/.test(new URL(url).hostname); hop++) {
    const reply = await fetch(url, { redirect: 'manual', headers: { cookie: cookie() } });
    for (const line of reply.headers.getSetCookie()) jar.set(.../^([^=]+)=([^;]*)/.exec(line).slice(1));
    const to = reply.headers.get('location');
    assert(to, `Neon answered ${reply.status} instead of going on`);
    url = new URL(to, url).href;
  }
  return { page: new URL(url), cookie: cookie() };
}
/** Whether Google or GitHub returns to this branch, which needs our own credentials, and not to Neon's shared address. */
export const isOwnApp = (page) => page.searchParams.get('redirect_uri')?.startsWith(`${process.env.NEON_AUTH_BASE_URL}/callback/`) ?? false;

let failed = 0;
/** Neon addresses are hidden: a message could hold one. */
const reason = (error) => {
  const parts = [];
  for (let e = error; e && parts.length < 4; e = e.cause ?? e.error ?? e.errors?.[0]) parts.push([e.code, String(e.message ?? '').split('\n').slice(0, 6).join(' ')].filter(Boolean).join(' '));
  return parts.join(' <- ').replace(/[\w.-]+\.neon\.tech/g, '[host]');
};
export async function check(name, work) {
  const start = performance.now();
  try {
    const note = await work();
    console.log(`PASS  ${name}${note ? ` (${note})` : ''}  ${Math.round(performance.now() - start)} ms`);
    return true;
  } catch (error) {
    failed++;
    console.log(`FAIL  ${name}: ${reason(error)}`);
    return false;
  }
}

/** A browser that keeps cookies, like a real one, and does not follow redirects. */
export function browser(jar = new Map()) {
  const send = async (method, path, body, headers) => {
    const response = await fetch(SITE + path, {
      method, redirect: 'manual', body: body && JSON.stringify(body),
      headers: { origin: SITE, cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...(body && { 'content-type': 'application/json' }), ...headers },
    });
    const set = response.headers.getSetCookie();
    for (const line of set) {
      const [, name, value] = /^([^=]+)=([^;]*)/.exec(line);
      if (value === '' || /max-age=0/i.test(line)) jar.delete(name);
      else jar.set(name, value);
    }
    const text = await response.text();
    let json;
    try { json = JSON.parse(text); } catch { /* a page */ }
    return { status: response.status, to: response.headers.get('location')?.replace(SITE, '') ?? null, text, json, code: json?.error?.code, set };
  };
  return { send, copy: () => browser(new Map(jar)), act: (action, body = {}) => send('POST', `/api/auth/${action}`, body), open: (path) => send('GET', path), jar };
}
/** Where a visitor ends up: the status, or the address they are sent to. */
export async function where(who, path) {
  const { status, to } = await who.open(path);
  return to ? to.split('?')[0] : status;
}
export const ok = (reply) => (assert(reply.status < 300, `${reply.status} ${reply.code}`), reply.json);
export const newPassword = () => randomBytes(12).toString('base64url');
export const newCollegeName = () => `Dummy College ${randomBytes(3).toString('hex')}`;
/** The phone number is not here, because each account needs its own: see newPerson(). */
export const DETAILS = { name: 'Dummy Student', course: 'B.Tech', department: 'Computer Science', yearOfStudy: 2, graduationYear: 2028, acceptedVersion: TERMS_VERSION };

/** What cleanUp() deletes. Add an email or college here before creating it. */
export const emails = [];
export const collegeIds = [];
export async function newPerson() {
  const inbox = await openInbox();
  emails.push(inbox.address);
  return { ...browser(), inbox, email: inbox.address, password: newPassword(), phone: `+919${String(randomInt(1e9)).padStart(9, '0')}` };
}
/** A student's login, which also creates the account. Returns the reply, and the subject of the email. */
export async function logInWithCode(who) {
  ok(await who.act('send-login-code', { email: who.email }));
  const { code, subject } = await who.inbox.nextCode();
  const reply = await who.act('sign-in-code', { email: who.email, code });
  ok(reply);
  return { reply, subject, code };
}
/** What anyone on the internet can do at Neon directly, without our site. */
export const atNeon = (path, body) => fetch(`${process.env.NEON_AUTH_BASE_URL}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: SITE }, body: JSON.stringify(body) });
/** For invited people. Creates the account with a password and confirms the email. Returns the subject of the email. This is not a login yet. */
export async function register(who, name = 'Dummy Person', token) {
  ok(await who.act('sign-up', { name, email: who.email, password: who.password, token }));
  const { code, subject } = await who.inbox.nextCode();
  ok(await who.act('verify-email', { email: who.email, code }));
  return subject;
}
export const logIn = async (who) => ok(await who.act('sign-in', { email: who.email, password: who.password }));
/** Registers the invited person, and takes the role from the link. */
export async function accept(who, link) {
  const token = link.split('#')[1];
  assert.equal(ok(await who.send('POST', '/api/invitations/open', { token })).email, who.email);
  await register(who, undefined, token);
  return ok(await who.send('POST', '/api/invitations/accept', { token, password: who.password })).role;
}

/** Deletes the accounts through Neon's own command, which also removes everything that belongs to them. */
export async function deletePeople(addresses) {
  const users = addresses.length ? await db.select({ id: neonUser.id }).from(neonUser).where(inArray(neonUser.email, addresses)) : [];
  // Neon sometimes fails one of several requests at once. What is left is counted below, so a real failure still shows.
  const remove = ({ id }) => neon(`neon-auth user delete ${id} --branch ${branch.id}`);
  await Promise.all(users.map((user) => remove(user).catch(() => remove(user))));
  if (addresses.length) {
    await db.delete(invitation).where(inArray(invitation.email, addresses));
    assert.equal((await db.select({ id: neonUser.id }).from(neonUser).where(inArray(neonUser.email, addresses))).length, 0);
  }
  return users.length;
}
/** Always the last step: deletes the invented people and colleges, closes the database and prints the outcome. */
export async function finish() {
  await check('dummy accounts and colleges are deleted', async () => {
    const people = await deletePeople(emails);
    if (collegeIds.length) await db.delete(college).where(inArray(college.id, collegeIds));
    return `${people} accounts, ${collegeIds.length} colleges`;
  });
  await close();
  console.log(failed ? `${failed} checks failed.` : 'All checks passed.');
  process.exitCode = failed ? 1 : 0;
}
