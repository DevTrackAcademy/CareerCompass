/**
 * A stand-in for Neon Auth, for tests without a network. Its tables have the columns that Neon really creates, and its
 * replies copy what the real service answered on 27 December 2026 (tests/e2e/auth.mjs checks the real one).
 */
import { randomUUID } from 'node:crypto';
import { vi } from 'vitest';
import { loginNote } from '../../src/server/auth.js';

export const ORIGIN = 'http://localhost:3000';
const BASE = 'https://neon-auth.test/neondb/auth';
const TOKEN = '__Secure-neon-auth.session_token';
const SHORT = '__Secure-neon-auth.dont_remember';
const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;

export const NEON_TABLES = `
  create schema neon_auth;
  create table neon_auth."user" (id uuid primary key default gen_random_uuid(), name text not null, email text not null unique, "emailVerified" boolean not null default false, image text,
    "createdAt" timestamptz not null default now(), "updatedAt" timestamptz not null default now(), role text, banned boolean, "banReason" text, "banExpires" timestamptz);
  create table neon_auth.session (id uuid primary key default gen_random_uuid(), "expiresAt" timestamptz not null, token text not null unique, "createdAt" timestamptz not null default now(),
    "updatedAt" timestamptz not null default now(), "ipAddress" text, "userAgent" text, "userId" uuid not null references neon_auth."user"(id) on delete cascade, "impersonatedBy" text, "activeOrganizationId" text);
  create table neon_auth.account (id uuid primary key default gen_random_uuid(), "accountId" text not null, "providerId" text not null, "userId" uuid not null references neon_auth."user"(id) on delete cascade, password text);
`;

/** Answers every fetch() of the server. Returns helpers and a record of what was sent. */
export function startNeonAuth(client) {
  Object.assign(process.env, { NEON_AUTH_BASE_URL: BASE, NEON_AUTH_COOKIE_SECRET: 'test-only-secret-of-more-than-32-characters', APP_URL: ORIGIN });
  const sent = [];
  const gets = [];
  const codes = new Map();
  let failure = null;
  const query = async (text, values) => (await client.query(text, values)).rows;
  const byEmail = async (email) => (await query('select * from neon_auth."user" where email = $1', [email.toLowerCase()]))[0];
  const passwordOf = async (userId) => (await query(`select password from neon_auth.account where "userId" = $1 and "providerId" = 'credential'`, [userId]))[0]?.password;
  /** A code works only for what it was sent for. */
  const sendCode = (email, type) => codes.set(email.toLowerCase(), { type, code: String(Math.floor(100000 + Math.random() * 900000)) });

  const reply = (status, body, cookies = []) => {
    const response = Response.json(body, { status });
    for (const cookie of cookies) response.headers.append('set-cookie', cookie);
    return response;
  };
  const refuse = (status, code) => reply(status, { code, message: code });
  const setCookie = (name, value, age) => `${name}=${value}; ${age === undefined ? '' : `Max-Age=${age}; `}Path=/; HttpOnly; Secure; SameSite=None; Partitioned`;
  const setToken = (token, age) => setCookie(TOKEN, token, age);
  const signIn = async (userId, lasts = WEEK) => {
    const token = randomUUID();
    await query('insert into neon_auth.session ("userId", token, "expiresAt") values ($1, $2, $3)', [userId, token, new Date(Date.now() + lasts)]);
    return token;
  };
  /**
   * Neon renews a session that is older than a day for seven more days, whatever its length was. Only the cookie
   * "dont_remember" or "disableRefresh" in the address stops it.
   */
  async function getSession({ searchParams }, cookie, session, user) {
    gets.push(cookie);
    if (searchParams.has('neon_auth_session_verifier') && cookie.includes('session_challenge=')) return reply(200, null, [setToken(await signIn(searchParams.get('neon_auth_session_verifier')), WEEK / 1000)]);
    if (!session) return reply(200, null, cookie.includes(TOKEN) ? [setToken('', 0), setCookie(SHORT, '', 0)] : []);
    if (cookie.includes(SHORT) || searchParams.has('disableRefresh') || session.expiresAt.getTime() - WEEK + DAY > Date.now()) return reply(200, { session, user });
    const [renewed] = await query('update neon_auth.session set "expiresAt" = $2, "updatedAt" = now() where id = $1 returning *', [session.id, new Date(Date.now() + WEEK)]);
    return reply(200, { session: renewed, user }, [setToken(renewed.token, WEEK / 1000)]);
  }
  const useCode = (email, otp, type) => {
    const sentCode = codes.get(email.toLowerCase());
    return sentCode?.code === otp && sentCode.type === type && codes.delete(email.toLowerCase());
  };

  const actions = {
    'sign-up/email': async ({ name, email, password, ...rest }) => {
      if (Object.keys(rest).length) return refuse(400, 'FIELD_NOT_ALLOWED');
      if (password.length < 8) return refuse(400, 'PASSWORD_TOO_SHORT');
      // An email that is taken gets the same answer. Nothing changes and no email is sent.
      if (!(await byEmail(email))) {
        const [{ id }] = await query('insert into neon_auth."user" (name, email) values ($1, $2) returning id', [name, email.toLowerCase()]);
        await query(`insert into neon_auth.account ("accountId", "providerId", "userId", password) values ($1::text, 'credential', $1::uuid, $2)`, [id, password]);
        sendCode(email, 'email-verification');
      }
      return reply(200, { token: null, user: { name, email } });
    },
    'sign-in/email': async ({ email, password }) => {
      const user = await byEmail(email);
      if (!user || (await passwordOf(user.id)) !== password) return refuse(401, 'INVALID_EMAIL_OR_PASSWORD');
      if (!user.emailVerified) {
        sendCode(email, 'email-verification');
        return refuse(403, 'EMAIL_NOT_VERIFIED');
      }
      const token = await signIn(user.id);
      return reply(200, { redirect: false, token, user: { id: user.id, email: user.email, name: user.name } }, [setToken(token, 604800)]);
    },
    // A code for a login is also sent to an email that has no account yet.
    'email-otp/send-verification-otp': async ({ email, type }) => ((type === 'sign-in' || (await byEmail(email))) && sendCode(email, type), reply(200, { success: true })),
    'sign-in/email-otp': async ({ email, otp }) => {
      if (!useCode(email, otp, 'sign-in')) return refuse(400, 'INVALID_OTP');
      await query(`insert into neon_auth."user" (name, email, "emailVerified") values ('', $1, true) on conflict (email) do update set "emailVerified" = true`, [email.toLowerCase()]);
      const user = await byEmail(email);
      const token = await signIn(user.id);
      return reply(200, { token, user: { id: user.id, email: user.email, name: user.name } }, [setToken(token, 604800)]);
    },
    'email-otp/verify-email': async ({ email, otp }) => {
      if (!useCode(email, otp, 'email-verification')) return refuse(400, 'INVALID_OTP');
      await query('update neon_auth."user" set "emailVerified" = true where email = $1', [email]);
      return reply(200, { status: true, token: null });
    },
    'email-otp/request-password-reset': async ({ email }) => ((await byEmail(email)) && sendCode(email, 'forget-password'), reply(200, { success: true })),
    'email-otp/reset-password': async ({ email, otp, password }) => {
      if (password.length < 8) return refuse(400, 'PASSWORD_TOO_SHORT');
      if (!useCode(email, otp, 'forget-password')) return refuse(400, 'INVALID_OTP');
      const { id } = await byEmail(email);
      await query(`update neon_auth.account set password = $2 where "userId" = $1 and "providerId" = 'credential'`, [id, password]);
      await query('delete from neon_auth.session where "userId" = $1', [id]);
      return reply(200, { success: true });
    },
    'sign-in/social': async ({ provider, callbackURL }) => {
      if (provider !== 'google') return refuse(400, 'PROVIDER_NOT_SUPPORTED');
      return reply(200, { url: `${BASE}/sign-in/social/init?to=${encodeURIComponent(callbackURL)}`, redirect: true });
    },
    'update-user': async ({ name }, user) => {
      if (!user) return refuse(401, 'UNAUTHORIZED');
      await query('update neon_auth."user" set name = $2 where id = $1', [user.id, name]);
      return reply(200, { status: true });
    },
    // By the ID of the account row. The name of the provider is not enough.
    'unlink-account': async ({ accountId }, user) => {
      if (typeof accountId !== 'string') return refuse(400, 'VALIDATION_ERROR');
      if (!user) return refuse(401, 'UNAUTHORIZED');
      const accounts = await query('select id from neon_auth.account where "userId" = $1', [user.id]);
      if (accounts.length === 1) return refuse(400, 'FAILED_TO_UNLINK_LAST_ACCOUNT');
      if (!accounts.some(({ id }) => id === accountId)) return refuse(400, 'ACCOUNT_NOT_FOUND');
      await query('delete from neon_auth.account where id = $1', [accountId]);
      return reply(200, { status: true });
    },
    'revoke-sessions': async (_, user) => {
      if (!user) return refuse(401, 'UNAUTHORIZED');
      await query('delete from neon_auth.session where "userId" = $1', [user.id]);
      return reply(200, { status: true }, [setToken('', 0)]);
    },
    'sign-out': async (_, user, token) => {
      await query('delete from neon_auth.session where token = $1', [token ?? '']);
      return reply(200, { success: true }, [setToken('', 0)]);
    },
  };

  async function answer(input, init = {}) {
    const request = new Request(input, init);
    if (!request.url.startsWith(`${BASE}/`)) throw new Error(`Unexpected request to ${new URL(request.url).origin}`);
    if (failure) throw failure;
    const path = new URL(request.url).pathname.replace('/neondb/auth/', '');
    const cookie = request.headers.get('cookie') ?? '';
    const token = new RegExp(`${TOKEN}=([^;]+)`).exec(cookie)?.[1];
    // Neon Auth itself does not return an expired session.
    const [session] = token ? await query('select * from neon_auth.session where token = $1 and "expiresAt" > now()', [token]) : [];
    const [user] = session ? await query('select * from neon_auth."user" where id = $1', [session.userId]) : [];
    if (path === 'get-session') return getSession(new URL(request.url), cookie, session, user);
    const body = await request.json();
    sent.push({ path, body, origin: request.headers.get('origin') });
    return actions[path] ? actions[path](body, user, token) : refuse(404, 'NOT_FOUND');
  }
  vi.stubGlobal('fetch', answer);

  return {
    sent,
    /** The cookies of every question about a session. */
    gets,
    codeFor: (email) => codes.get(email.toLowerCase())?.code,
    /** Calls Neon Auth as anyone on the internet can, without our site. */
    direct: async (path, body) => (await answer(`${BASE}/${path}`, { method: 'POST', body: JSON.stringify(body) })).json(),
    /** Makes every call fail with `error`, or work again with null. */
    fail(error) { failure = error; },
    /** The cookies of someone who already exists: after a "password" or "code" login on our site, or with null after any other. */
    async cookieFor(userId, { kind = 'password' } = {}) {
      const token = await signIn(userId);
      return `${TOKEN}=${token}${kind ? `; ${loginNote(kind, token).split(';')[0]}` : ''}`;
    },
    /** The cookies of a login without "remember me", which lasts a day. Our own site does not offer it. */
    shortCookieFor: async (userId) => `${TOKEN}=${await signIn(userId, DAY)}; ${SHORT}=true.signature`,
    async addLogin(userId, { provider = 'credential', password = null } = {}) {
      await query('insert into neon_auth.account ("accountId", "providerId", "userId", password) values ($1::text, $2, $1::uuid, $3)', [userId, provider, password]);
    },
  };
}
