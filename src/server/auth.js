/**
 * Neon Auth: who someone is. SERVER ONLY. Passwords, codes, sessions and Google and GitHub logins are Neon's; nothing
 * here creates or checks them. What a person may do is decided in access.js.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { handleAuthRequest, NEON_AUTH_SESSION_COOKIE_NAME as SESSION, NEON_AUTH_SESSION_DATA_COOKIE_NAME as COPY, parseCookieValue, parseSetCookies, serializeSetCookie, validateSessionData } from '@neon/auth/server';
import { SignJWT } from 'jose';

export function authConfig() {
  const { NEON_AUTH_BASE_URL: baseUrl, NEON_AUTH_COOKIE_SECRET: secret } = process.env;
  if (!baseUrl || !secret) throw new Error('NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET must be set. See .env.example.');
  return { baseUrl, secret };
}

export function appOrigin() {
  if (!process.env.APP_URL) throw new Error('APP_URL must be set. See .env.example.');
  return new URL(process.env.APP_URL).origin;
}

const WAIT_MS = 10_000;
// proxy.js asks for the session, and Amplify stops it after 10 seconds. This leaves time to answer.
const SESSION_WAIT_MS = 5_000;
/** `code` makes db/retry.js treat it like a database that is briefly unreachable. */
const unavailable = () => Object.assign(new Error('Neon Auth did not answer.'), { code: 'NETWORK_ERROR' });

async function withinTime(promise, waitMs) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(unavailable()), waitMs); })]);
  } finally {
    clearTimeout(timer);
  }
}

// The class of a problem, never the details: they can hold an address or an email.
const say = (level) => (message) => console[level](message);
const log = { error: say('error'), warn: say('warn'), info() {}, debug() {} };

/**
 * One request to Neon Auth with ALL of the visitor's Neon cookies. Neon renews a normal session for another seven days when
 * it is a day old, but never one that was meant to be short. Only the cookie "dont_remember" says which one it is. The
 * SDK's own session functions (handleAuthProxyRequest, middleware) leave that cookie out, so every short session became a
 * seven-day one, and they also drop the renewed cookie of a normal session. That is why they are not used here.
 */
async function askNeon(headers, path, { query = '', body, waitMs = WAIT_MS } = {}) {
  const { baseUrl } = authConfig();
  const sent = new Headers({ origin: appOrigin() });
  if (body) sent.set('content-type', 'application/json');
  for (const name of ['cookie', 'user-agent']) if (headers.get(name)) sent.set(name, headers.get(name));
  const request = new Request(`${appOrigin()}/${query}`, { method: body ? 'POST' : 'GET', headers: sent, body: body && JSON.stringify(body) });
  const response = await withinTime(handleAuthRequest(baseUrl, request, path, log), waitMs);
  if (response.status >= 500) throw unavailable();
  // Neon writes its cookies for other sites. Ours are only for this one.
  const cookies = response.headers.getSetCookie().flatMap(parseSetCookies).map((cookie) => ({ ...cookie, secure: true, sameSite: 'lax', partitioned: undefined }));
  return { ok: response.ok, status: response.status, data: await response.json().catch(() => null), cookies };
}

/** The headers of a request with some cookies changed, or removed with null. */
function changeCookies(headers, changes) {
  const kept = (headers.get('cookie') ?? '').split('; ').filter((pair) => pair && !Object.hasOwn(changes, pair.slice(0, pair.indexOf('='))));
  const added = Object.entries(changes).filter(([, value]) => value !== null).map(([name, value]) => `${name}=${value}`);
  const changed = new Headers(headers);
  changed.set('cookie', [...kept, ...added].join('; '));
  return changed;
}
export const withoutSession = (headers) => changeCookies(headers, { [SESSION]: null, [COPY]: null });

// Neon's answer about a session is kept for up to 5 minutes in a signed cookie, so that not every request has to ask
// Neon. It has the name and form of the SDK's own copy, which the SDK also writes at the end of a Google or GitHub login.
const COPY_SECONDS = 300;
const copyCookie = (value, maxAge) => serializeSetCookie({ name: COPY, value, path: '/', httpOnly: true, secure: true, sameSite: 'lax', maxAge });

async function signCopy({ session, user }) {
  const seconds = Math.min(COPY_SECONDS, Math.floor((Date.parse(session.expiresAt) - Date.now()) / 1000));
  const value = await new SignJWT({ session, user }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setIssuedAt().setSubject(user.id)
    .setExpirationTime(Math.floor(Date.now() / 1000) + seconds).sign(new TextEncoder().encode(authConfig().secret));
  return { value, cookie: copyCookie(value, seconds) };
}

/** Neon's saved answer from the signed cookie, or null. It is worth nothing without a session cookie. */
async function readCopy(headers) {
  const cookies = headers.get('cookie') ?? '';
  const value = parseCookieValue(cookies, COPY);
  if (!value || !parseCookieValue(cookies, SESSION)) return null;
  const { valid, payload } = await validateSessionData(value, authConfig().secret);
  return valid && payload.session && payload.user ? payload : null;
}

async function askForSession(headers, query) {
  const { status, data, cookies } = await askNeon(headers, 'get-session', { query, waitMs: SESSION_WAIT_MS });
  if (status === 429) throw unavailable();
  return { found: data?.session && data.user ? data : null, cookies };
}

/**
 * The session behind a request's cookies, or null. The signed copy alone does not prove that the session still exists:
 * access.js also looks it up. "disableRefresh": a page cannot set cookies, so only proxy.js may renew a session.
 */
export async function readSession(headers) {
  if (!parseCookieValue(headers.get('cookie') ?? '', SESSION)) return null;
  const { session, user } = (await readCopy(headers)) ?? (await askForSession(headers, '?disableRefresh=true')).found ?? {};
  return session ? { sessionId: session.id, userId: user.id } : null;
}

/**
 * For proxy.js: asks Neon again when the signed copy has ended, which is also when Neon renews a normal session. Returns
 * { signedIn, headers, cookies }: `headers` are for the page that comes next, and `cookies` are for the browser.
 */
export async function renewSession(headers) {
  if (!parseCookieValue(headers.get('cookie') ?? '', SESSION)) return { signedIn: false, headers, cookies: [] };
  if (await readCopy(headers)) return { signedIn: true, headers, cookies: [] };
  const { found, cookies } = await askForSession(headers, '');
  if (!found) return { signedIn: false, headers: withoutSession(headers), cookies: [...cookies.map(serializeSetCookie), copyCookie('', 0)] };
  const copy = await signCopy(found);
  return { signedIn: true, headers: changeCookies(headers, { [COPY]: copy.value }), cookies: [...cookies.map(serializeSetCookie), copy.cookie] };
}

// Neon does not record how a session began. Staff and administrators may use only a password, and a password never opens a
// student account (see problemOf in access.js). So our server signs a note for each login with a password or an emailed
// code. The note belongs to one session of Neon's and is worth nothing without it.
const NOTE = '__Host-devtrack.password-login';
/** `kind` is "password" or "code". */
const signNote = (kind, token) => createHmac('sha256', authConfig().secret).update(`${kind}-login:${token}`).digest('base64url');
const noteCookie = (value, maxAge) => `${NOTE}=${value}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`;

/** The cookie to add to a login of this kind. `token` is the session token in Neon's reply. 400 days: the session ends first. */
export const loginNote = (kind, token) => noteCookie(signNote(kind, token), 34_560_000);
export const noLoginNote = () => noteCookie('', 0);

/** Whether this session began on our site with a login of this kind, and not with Google, GitHub or in another way. */
export function beganWith(headers, kind, token) {
  const pair = (headers.get('cookie') ?? '').split('; ').find((text) => text.startsWith(`${NOTE}=`));
  const given = Buffer.from(pair?.slice(NOTE.length + 1) ?? '');
  const expected = Buffer.from(signNote(kind, token));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Sends one login action to Neon Auth for this visitor. `body` is built by our server, never passed through.
 * Returns { ok, status, code, data, cookies }. The cookies must be added to our reply for the login to last.
 */
export async function callNeonAuth(request, path, body) {
  const { ok, status, data, cookies } = await askNeon(request.headers, path, { body });
  // A copy of the session before a login or logout must not outlive it.
  const changed = cookies.some(({ name }) => name === SESSION);
  return { ok, status, code: data?.code, data, cookies: [...cookies.map(serializeSetCookie), ...(changed ? [copyCookie('', 0)] : [])] };
}
