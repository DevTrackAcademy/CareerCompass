/**
 * The frame around every API route. SERVER ONLY. It checks who is asking and the shape of the request, and turns errors
 * into { error: { code, message } } with the engine's codes and no internal details.
 */
import { ServiceError } from '../v2/server/assessmentService.ts';
import { can, loadActor, problemOf } from './access.js';
import { appOrigin } from './auth.js';
import { getDb } from './db/client.js';
import { isTemporary, withRetry } from './db/retry.js';

const STATUS = {
  INVALID_REQUEST: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN_ORIGIN: 403,
  FORBIDDEN: 403,
  CONSENT_REQUIRED: 403,
  ACCOUNT_BLOCKED: 403,
  PROFILE_INCOMPLETE: 403,
  EMAIL_NOT_VERIFIED: 403,
  WRONG_PASSWORD: 403,
  LOGIN_REFUSED: 400,
  INVALID_EMAIL_OR_PASSWORD: 400,
  PASSWORD_TOO_SHORT: 400,
  PASSWORD_TOO_LONG: 400,
  INVALID_EMAIL: 400,
  INVALID_OTP: 400,
  OTP_EXPIRED: 400,
  TOO_MANY_ATTEMPTS: 400,
  FAILED_TO_UNLINK_LAST_ACCOUNT: 400,
  SESSION_NOT_FRESH: 403,
  NOT_FOUND: 404,
  SESSION_NOT_FOUND: 404,
  CONFLICT: 409,
  SESSION_FINISHED: 409,
  RESULT_NOT_READY: 409,
  SURVEY_NOT_COMPLETED: 409,
  SURVEY_COOLDOWN: 409,
  OUT_OF_ORDER: 409,
  ANSWER_CONFLICT: 409,
  ANSWER_LOCKED: 409,
  VERSION_CHANGED: 409,
  SESSION_EXPIRED: 410,
  INVITATION_INVALID: 410,
  TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  RELEASE_BLOCKED: 503,
  REGISTRATION_CLOSED: 503,
  BUSY: 503,
};
const MAX_BODY = 16 * 1024;
const PER_MINUTE = 240;
const STARTS_PER_MINUTE = 10;
// Per address, for visitors who are not logged in. A whole classroom can share one address.
const VISITOR_PER_MINUTE = 240;
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export const isId = (value) => UUID.test(value);

function reply(status, body, headers, cookies = []) {
  const response = Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
  for (const cookie of cookies) response.headers.append('set-cookie', cookie);
  return response;
}

/** Requests per user, address or email in the current minute. Each copy of the application counts for itself. */
export function limiter(limit) {
  let minute;
  let counts;
  return (key) => {
    const current = Math.floor(Date.now() / 60_000);
    if (current !== minute) [minute, counts] = [current, new Map()];
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (counts.get(key) > limit) throw new ServiceError('RATE_LIMITED', 'Too many requests. Please wait a minute and try again.');
  };
}
const countRequest = limiter(PER_MINUTE);
const countStart = limiter(STARTS_PER_MINUTE);
const countVisitor = limiter(VISITOR_PER_MINUTE);

/** A browser adds Origin to every request that changes data, and another site cannot change it. */
function assertOwnSite(request) {
  if (request.headers.get('origin') !== appOrigin()) throw new ServiceError('FORBIDDEN_ORIGIN', 'This address is not allowed to use the service.');
}

async function readBody(request) {
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) throw new ServiceError('UNSUPPORTED_MEDIA_TYPE', 'Requests must be sent as JSON.');
  const tooLarge = () => new ServiceError('TOO_LARGE', 'The request is too large.');
  if (Number(request.headers.get('content-length')) > MAX_BODY) throw tooLarge();
  const text = await request.text();
  if (Buffer.byteLength(text) > MAX_BODY) throw tooLarge();
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** The signed-in person, if they may use this route. The role, college and permissions come from the database. */
async function authorize(request, { roles, permission, incomplete }) {
  const actor = await withRetry(() => loadActor(getDb(), request.headers));
  if (!actor) throw new ServiceError('UNAUTHENTICATED', 'Please log in again. Your saved answers are kept.');
  countRequest(actor.userId);
  const problem = problemOf(actor);
  if (problem === 'PROFILE_INCOMPLETE') {
    if (incomplete) return actor;
    throw new ServiceError('PROFILE_INCOMPLETE', 'Please complete your profile first.');
  }
  if (problem) throw new ServiceError('ACCOUNT_BLOCKED', 'This account cannot be used at the moment.');
  // The same answer as for an address that does not exist.
  if (!roles.includes(actor.role)) throw new ServiceError('NOT_FOUND', 'We could not find this.');
  if (permission && !can(actor, permission)) throw new ServiceError('FORBIDDEN', 'You do not have permission for this.');
  return actor;
}

/**
 * Makes a route handler. Only students may use it, unless `roles` says otherwise. `permission` is needed on top of the
 * role, `incomplete` also admits someone who has no profile yet, and `open` admits everyone. `parse` checks an untrusted
 * body and returns undefined to refuse it. `run` gets the person from the login, never from the request. It may run
 * twice after a lost connection, so it must be repeatable, unless `once` is set.
 */
export function route(run, { roles = ['student'], permission, incomplete = false, open = false, write = false, start = false, once = false, parse } = {}) {
  return async (request, context) => {
    try {
      if (write) assertOwnSite(request);
      // The hosting service sets this address. Without one, all visitors share a limit.
      if (open) countVisitor(request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '');
      const actor = open ? null : await authorize(request, { roles, permission, incomplete });
      if (start) countStart(actor.userId);
      const { attemptId, id } = (await context?.params) ?? {};
      if (attemptId !== undefined && !isId(attemptId)) throw new ServiceError('SESSION_NOT_FOUND', 'We could not find this survey.');
      if (id !== undefined && !UUID.test(id)) throw new ServiceError('NOT_FOUND', 'We could not find this.');
      const input = parse && parse(await readBody(request));
      if (parse && input === undefined) throw new ServiceError('INVALID_REQUEST', 'The request was not understood.');
      const work = () => run({ actor, userId: actor?.userId, attemptId, id, input, request });
      const { status = 200, body, cookies } = await (once ? work() : withRetry(work));
      return reply(status, body, undefined, cookies);
    } catch (error) {
      return replyToError(error);
    }
  };
}

function replyToError(error) {
  if (error instanceof ServiceError) return reply(STATUS[error.code] ?? 500, { error: { code: error.code, message: error.message } }, error.code === 'RATE_LIMITED' ? { 'retry-after': '60' } : undefined);
  if (isTemporary(error)) {
    console.error('The database or Neon Auth could not be reached.');
    return reply(503, { error: { code: 'BUSY', message: 'We could not reach your saved data. Nothing you saved earlier is lost. Please try again.' } }, { 'retry-after': '2' });
  }
  // The class only: a message could quote an answer or an address.
  console.error(`Unexpected error in the API (${error?.constructor?.name}, ${error?.cause?.code ?? error?.code ?? 'no code'}).`);
  return reply(500, { error: { code: 'INTERNAL', message: 'Something went wrong on our side. Nothing you saved earlier is lost. Please try again.' } });
}
