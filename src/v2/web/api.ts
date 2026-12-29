/** DevTrack V2 web app — typed API client. No assessment rule lives here: the server decides everything. */
import { API_PREFIX, type AnswerAccepted, type AnswerRequest, type ApiErrorCode, type AvailabilityView, type CreatedSession, type ResultView, type SessionView } from '../server/contracts.ts';
import { readAccepted, readAvailability, readCreated, readError, readFinished, readResult, readSession } from './replies.ts';

/**
 * 'OFFLINE': no complete reply arrived. 'UNUSABLE_REPLY': one arrived, but it cannot be shown safely.
 * Either way it is unknown whether the request was carried out. Repeating it is safe.
 */
export type ClientErrorCode = ApiErrorCode | 'OFFLINE' | 'UNUSABLE_REPLY';

export class ApiFailure extends Error {
  readonly code: ClientErrorCode;
  constructor(code: ClientErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export const OFFLINE_MESSAGE = 'We could not reach DevTrack. Check that it is still running, then try again.';
export const UNUSABLE_MESSAGE = 'DevTrack sent a reply this page could not use, so nothing from it is shown. Please try again.';
export const PLAIN_FAILURE = 'Something went wrong. Please try again.';
const NOT_OPEN = 'DevTrack is not open to students at the moment.';
/** After these two failures nobody can know whether the request was carried out, so the page says so. */
export const ANSWER_UNSURE = 'Your choice is still selected. It may already have been saved; trying again will not count it twice.';
export const DELETE_UNSURE = 'We do not know yet whether your answers were deleted.';
const TIMEOUT_MS = 15_000;

export interface Api {
  availability(): Promise<AvailabilityView>;
  start(consentVersion: string | undefined): Promise<CreatedSession>;
  session(token: string): Promise<SessionView>;
  answer(token: string, answer: AnswerRequest): Promise<AnswerAccepted>;
  finish(token: string): Promise<SessionView>;
  result(token: string): Promise<ResultView>;
  remove(token: string): Promise<void>;
}

export function createApi(send: typeof fetch = (...args) => fetch(...args)): Api {
  /** `read` checks the reply; null = the only valid reply is an empty 204. */
  async function call<T>(method: 'GET' | 'POST' | 'DELETE', path: string, read: ((data: unknown) => T) | null, token?: string, body?: unknown, unsure = ''): Promise<T> {
    const lost = (code: 'OFFLINE' | 'UNUSABLE_REPLY'): ApiFailure => new ApiFailure(code, `${code === 'OFFLINE' ? OFFLINE_MESSAGE : UNUSABLE_MESSAGE}${unsure === '' ? '' : ` ${unsure}`}`);
    let response: Response;
    let raw: string;
    try {
      response = await send(`${API_PREFIX}${path}`, {
        method,
        headers: { ...(method === 'POST' ? { 'Content-Type': 'application/json' } : {}), ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }) },
        ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
        cache: 'no-store',
        credentials: 'omit',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      raw = await response.text();
    } catch {
      throw lost('OFFLINE');
    }
    let data: unknown;
    try {
      data = raw === '' ? undefined : JSON.parse(raw);
    } catch {
      data = undefined;
    }
    if (response.ok) {
      if (read === null) {
        if (response.status !== 204) throw lost('UNUSABLE_REPLY');
        return undefined as T;
      }
      try {
        return read(data);
      } catch {
        throw lost('UNUSABLE_REPLY');
      }
    }
    const error = readError(data);
    if (error !== undefined) throw new ApiFailure(error.code, error.message !== '' ? error.message : error.code === 'RELEASE_BLOCKED' ? NOT_OPEN : PLAIN_FAILURE);
    // Something between the page and DevTrack answered: DevTrack itself was not reached.
    if ([502, 503, 504].includes(response.status)) throw lost('OFFLINE');
    // Not DevTrack's own error, so its text is not shown: it could be technical.
    throw new ApiFailure('INTERNAL', `${PLAIN_FAILURE}${unsure === '' ? '' : ` ${unsure}`}`);
  }
  return {
    availability: () => call('GET', '/availability', readAvailability),
    start: (consentVersion) => call('POST', '/sessions', readCreated, undefined, { acknowledged: true, ...(consentVersion === undefined ? {} : { consentVersion }) }),
    session: (token) => call('GET', '/session', readSession, token),
    answer: (token, answer) => call('POST', '/session/answers', readAccepted(answer.position), token, answer, ANSWER_UNSURE),
    finish: (token) => call('POST', '/session/finish', readFinished, token),
    result: (token) => call('GET', '/session/result', readResult, token),
    remove: (token) => call<void>('DELETE', '/session', null, token, undefined, DELETE_UNSURE),
  };
}
