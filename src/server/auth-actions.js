/**
 * The login actions a visitor may use. SERVER ONLY. The browser never talks to Neon Auth and cannot choose its
 * settings: each action takes a few named fields, and everything else is written here. Neon Auth has more functions
 * (deleting users, organizations, phone codes); they cannot be reached from the website.
 */
import { eq } from 'drizzle-orm';
import { ServiceError } from '../v2/server/assessmentService.ts';
import { loadActor } from './access.js';
import { limiter } from './api.js';
import { appOrigin, callNeonAuth, loginNote, noLoginNote } from './auth.js';
import { getDb } from './db/client.js';
import { neonAccount, neonUser } from './db/schema/index.js';
import { onboardingClosed, onboardingOpen } from './people/consent.js';
import { readInvitation } from './people/invitations.js';
import { parseToken } from './people/requests.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FIELDS = {
  email: (value) => typeof value === 'string' && value.length <= 254 && EMAIL.test(value.trim()),
  name: (value) => typeof value === 'string' && value.trim().length >= 2 && value.length <= 100 && !/\p{Cc}/u.test(value),
  // 8 to 128 is Neon Auth's own rule.
  password: (value) => typeof value === 'string' && value.length >= 1 && value.length <= 128,
  code: (value) => /^\d{6}$/.test(value),
  provider: (value) => value === 'google' || value === 'github',
  // The secret of an invitation link, if the visitor has one.
  token: (value) => value === undefined || parseToken({ token: value }) !== undefined,
};
const clean = (value) => value.trim().toLowerCase();

// So that nobody can flood a mailbox through our site, one address gets at most three emails a minute, of all kinds together.
const countEmail = limiter(3);
const SENDS_EMAIL = ['send-login-code', 'sign-up', 'send-code', 'request-reset'];

// There is no limit of our own on login attempts. Neon Auth let 40 logins through in 6 seconds (measured on
// 27 December 2026), so guessing passwords must be stopped in front of the application, for example with AWS WAF.
const ACTIONS = {
  // Students log in with a code from an email. For a new email address, Neon creates the account with the first code.
  'send-login-code': { fields: ['email'], check: mayUseCode, path: 'email-otp/send-verification-otp', body: ({ email }) => ({ email: clean(email), type: 'sign-in' }) },
  'sign-in-code': { fields: ['email', 'code'], check: mayUseCode, path: 'sign-in/email-otp', body: ({ email, code }) => ({ email: clean(email), otp: code }), note: 'code' },
  // Passwords are for staff and Super Admins, who register with an invitation.
  'sign-up': { fields: ['name', 'email', 'password', 'token'], check: mustBeInvited, path: 'sign-up/email', body: ({ name, email, password }) => ({ name: name.trim(), email: clean(email), password }) },
  'send-code': { fields: ['email'], path: 'email-otp/send-verification-otp', body: ({ email }) => ({ email: clean(email), type: 'email-verification' }) },
  'verify-email': { fields: ['email', 'code'], path: 'email-otp/verify-email', body: ({ email, code }) => ({ email: clean(email), otp: code }) },
  'sign-in': { fields: ['email', 'password'], path: 'sign-in/email', body: ({ email, password }) => ({ email: clean(email), password }), note: 'password' },
  // Google or GitHub sends the visitor to /dashboard, where proxy.js finishes the login.
  social: { fields: ['provider'], check: mustBeOpen, path: 'sign-in/social', body: ({ provider }) => ({ provider, callbackURL: `${appOrigin()}/dashboard`, errorCallbackURL: `${appOrigin()}/login` }) },
  'request-reset': { fields: ['email'], path: 'email-otp/request-password-reset', body: ({ email }) => ({ email: clean(email) }) },
  'reset-password': { fields: ['email', 'code', 'password'], path: 'email-otp/reset-password', body: ({ email, code, password }) => ({ email: clean(email), otp: code, password }) },
  'remove-logins': { fields: [], run: removeLogins },
  'sign-out': { fields: [], path: 'sign-out', body: () => ({}) },
};

/** What the visitor is told. Any other refusal becomes LOGIN_REFUSED. */
const MESSAGES = {
  INVALID_EMAIL_OR_PASSWORD: 'Invalid email or password. Please check your credentials and try again.',
  EMAIL_NOT_VERIFIED: 'Please confirm your email address first. We sent you a code.',
  PASSWORD_TOO_SHORT: 'Password must be at least 8 characters long.',
  PASSWORD_TOO_LONG: 'Password must be 128 characters or fewer.',
  INVALID_EMAIL: 'Please enter a valid email address.',
  INVALID_OTP: 'This code is not correct. Please check it, or ask for a new one.',
  OTP_EXPIRED: 'This code has expired. Please ask for a new one.',
  TOO_MANY_ATTEMPTS: 'Too many wrong codes. Please ask for a new one.',
  FAILED_TO_UNLINK_LAST_ACCOUNT: 'This is your only way to log in. Please set a password first, with "Forgot Password?" on the login page.',
  SESSION_NOT_FRESH: 'Please log out, log in again and then repeat this.',
};

export const isAction = (name) => Object.hasOwn(ACTIONS, name);

export function parseAction(name, body) {
  const { fields } = ACTIONS[name];
  const known = typeof body === 'object' && body !== null && !Array.isArray(body) && Object.keys(body).every((key) => fields.includes(key));
  return known && fields.every((field) => FIELDS[field](body[field])) ? body : undefined;
}

/** Google and GitHub create an account at the first login, and only students may use them. */
function mustBeOpen() {
  if (!onboardingOpen()) throw onboardingClosed();
}

/** Only someone with an open invitation can register with a password, and only with the invited email. */
async function mustBeInvited({ email, token }) {
  const invited = token && (await readInvitation(getDb(), { token }));
  if (invited && invited.email === clean(email)) return;
  mustBeOpen();
  throw new ServiceError('LOGIN_REFUSED', 'Please create your account with a code sent to your email.');
}

/**
 * While student accounts are closed, a code must not create one. An unknown email then gets the same answers as a known one,
 * but no email is sent and no code works.
 */
async function mayUseCode({ email, code }) {
  if (onboardingOpen()) return true;
  const [known] = await getDb().select({ id: neonUser.id }).from(neonUser).where(eq(neonUser.email, clean(email)));
  if (!known && code) throw refusal('INVALID_OTP');
  return Boolean(known);
}

/** Runs the action. Returns { body, cookies }. The reply never holds a session token, so no script can read one. */
export async function runAction(name, { request, input }) {
  const { path, body, run, check, note } = ACTIONS[name];
  if (run) return run(request);
  // Before the check, so that an unknown address gets the same answers as a known one.
  if (SENDS_EMAIL.includes(name)) countEmail(clean(input.email));
  if ((await check?.(input)) === false) return { body: {}, cookies: [] };
  const { ok, status, code, data, cookies } = await callNeonAuth(request, path, body(input));
  if (ok && note) cookies.push(loginNote(note, data.token));
  if (name === 'sign-out') cookies.push(noLoginNote());
  if (ok) return { body: name === 'social' ? { url: data.url } : {}, cookies };
  if (status === 429) throw new ServiceError('RATE_LIMITED', 'Too many attempts. Please wait a minute and try again.');
  // Leaving always works for the visitor, also when the session is already gone.
  if (name === 'sign-out') return { body: {}, cookies };
  if (name === 'social') throw new ServiceError('LOGIN_REFUSED', 'This login is not available yet. Please use a code sent to your email.');
  throw refusal(code);
}

const refusal = (code) => new ServiceError(MESSAGES[code] ? code : 'LOGIN_REFUSED', MESSAGES[code] ?? 'Something went wrong. Please try again.');

/** Leaves only the password, and ends every session of the account, because some may have begun with Google or GitHub. */
async function removeLogins(request) {
  const actor = await loadActor(getDb(), request.headers);
  if (!actor) throw new ServiceError('UNAUTHENTICATED', 'Please log in again.');
  const logins = await getDb().select({ id: neonAccount.id, provider: neonAccount.providerId }).from(neonAccount).where(eq(neonAccount.userId, actor.userId));
  if (!logins.some(({ provider }) => provider === 'credential')) throw refusal('FAILED_TO_UNLINK_LAST_ACCOUNT');
  const steps = logins.filter(({ provider }) => provider !== 'credential').map(({ id }) => ['unlink-account', { accountId: id }]);
  let last;
  for (const [path, body] of [...steps, ['revoke-sessions', {}]]) {
    last = await callNeonAuth(request, path, body);
    if (!last.ok) throw refusal(last.code);
  }
  return { body: {}, cookies: [...last.cookies, noLoginNote()] };
}

/** Changes the name of the person who sent `request`. Returns the cookies for the reply. */
export async function changeName(request, name) {
  const { ok, status, cookies } = await callNeonAuth(request, 'update-user', { name });
  if (status === 429) throw new ServiceError('RATE_LIMITED', 'Your details are saved, but not your name. Please wait a minute and save again.');
  if (!ok) throw new ServiceError('LOGIN_REFUSED', 'Your details are saved, but not your name. Please try again.');
  return cookies;
}
