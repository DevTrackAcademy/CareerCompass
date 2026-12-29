/**
 * DevTrack V2 — HTTP layer over AssessmentService (mega mission 27). Uses the existing Express dependency.
 *
 * It checks the shape of requests, maps errors to status codes and adds protections; it holds no assessment
 * rule. There are NO administrative or reviewer routes: they need real authentication, which does not exist
 * (docs/v2/M28/M28_AUTHENTICATION_DESIGN.md).
 *
 * - The access token travels in the Authorization header, never in a URL or cookie (so no cross-site request
 *   can carry it).
 * - Host and Origin must be on the allow-list: a web page elsewhere cannot reach a local server through a
 *   re-pointed domain name (DNS rebinding).
 * - Logs carry the method, route, status and duration, and for an unexpected error its class and code position:
 *   never a token, an answer, an address or an error message.
 */
import { randomUUID } from 'node:crypto';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { isRecord } from '../config/validationPrimitives.ts';
import { CONSENT_VERSION, ServiceError, type AssessmentService } from './assessmentService.ts';
import { API_PREFIX, type AnswerRequest, type ApiError, type ApiErrorCode } from './contracts.ts';

export const STATUS_OF: Readonly<Record<ApiErrorCode, number>> = Object.freeze({
  RELEASE_BLOCKED: 403,
  INVALID_REQUEST: 400,
  TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  FORBIDDEN_ORIGIN: 403,
  SESSION_NOT_FOUND: 401,
  SESSION_EXPIRED: 410,
  SESSION_FINISHED: 409,
  RESULT_NOT_READY: 409,
  OUT_OF_ORDER: 409,
  ANSWER_CONFLICT: 409,
  VERSION_CHANGED: 409,
  RATE_LIMITED: 429,
  BUSY: 503,
  NOT_FOUND: 404,
  METHOD_NOT_ALLOWED: 405,
  INTERNAL: 500,
});

export interface LogEntry {
  readonly requestId: string;
  readonly method: string;
  readonly route: string;
  readonly status: number;
  readonly ms: number;
  readonly code?: ApiErrorCode;
  /** Only for an unexpected error: its class and where it was thrown, e.g. "TypeError at engine.ts:12". Never its message. */
  readonly fault?: string;
}

export interface HttpAppOptions {
  readonly service: AssessmentService;
  /** Accepted Host header values, for example "127.0.0.1:4310". */
  readonly allowedHosts: readonly string[];
  /** Folder with the built web app; absent = API only. */
  readonly webRoot?: string;
  readonly log?: (entry: LogEntry) => void;
  /** Requests per minute per client. PROVISIONAL values for a local server. */
  readonly rate?: Readonly<{ perMinute: number; newSessionsPerMinute: number }>;
  readonly now?: () => number;
}

export const DEFAULT_RATE = Object.freeze({ perMinute: 300, newSessionsPerMinute: 20 });
export const MAX_BODY = '4kb';

/** Fixed-window counter. Memory is bounded: the whole window is dropped each minute. */
function limiter(limit: number, now: () => number): (key: string) => boolean {
  let windowStart = now();
  let counts = new Map<string, number>();
  return (key) => {
    if (now() - windowStart >= 60_000) {
      windowStart = now();
      counts = new Map();
    }
    const n = (counts.get(key) ?? 0) + 1;
    counts.set(key, n);
    return n <= limit;
  };
}

/** Class and code position of an unexpected error, and the number of an SQLite fault (5 locked, 10 disk, 11 damaged, 13 full). The message is left out: it could quote an answer or a key. */
export function faultOf(error: unknown): string {
  if (!(error instanceof Error)) return 'not an Error object';
  const kind = /^[A-Za-z]{1,40}$/.test(error.name) ? error.name : 'Error';
  const { errcode } = error as { errcode?: unknown };
  const sqlite = Number.isInteger(errcode) ? ` (SQLite ${String(errcode)})` : '';
  // Only the text after the message is searched, so a message cannot pass for a position.
  const stack = error.stack ?? '';
  const start = error.message === '' ? 0 : stack.indexOf(error.message);
  const place = start < 0 ? null : /[\\/]([\w.-]{1,60}\.[cm]?[jt]sx?:\d+):\d+\)?$/m.exec(stack.slice(start + error.message.length));
  return `${place === null ? kind : `${kind} at ${place[1]}`}${sqlite}`;
}

const onlyKeys = (o: Record<string, unknown>, keys: readonly string[]): boolean => Object.keys(o).every((k) => keys.includes(k));

/** Checks an untrusted answer body. Unknown fields are refused rather than ignored. */
export function parseAnswer(body: unknown): AnswerRequest | undefined {
  if (!isRecord(body) || !onlyKeys(body, ['position', 'itemId', 'status', 'value'])) return undefined;
  const { position, itemId, status, value } = body;
  if (typeof position !== 'number' || !Number.isInteger(position) || position < 0 || position > 49) return undefined;
  if (typeof itemId !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(itemId)) return undefined;
  if (status === 'answered') return typeof value === 'string' && value.length > 0 && value.length <= 100 ? { position, itemId, status, value } : undefined;
  if (status === 'skipped' || status === 'not_tried_yet') return Object.hasOwn(body, 'value') ? undefined : { position, itemId, status };
  return undefined;
}

export function parseStart(body: unknown): { acknowledged: true; consentVersion?: string } | undefined {
  if (!isRecord(body) || !onlyKeys(body, ['acknowledged', 'consentVersion']) || body.acknowledged !== true) return undefined;
  if (body.consentVersion === undefined) return { acknowledged: true };
  return typeof body.consentVersion === 'string' && CONSENT_VERSION.test(body.consentVersion) ? { acknowledged: true, consentVersion: body.consentVersion } : undefined;
}

function bearer(req: Request): string {
  const m = /^Bearer ([A-Za-z0-9_-]{1,200})$/.exec(req.get('authorization') ?? '');
  return m === null ? '' : m[1]!;
}

function invalid(): ServiceError {
  return new ServiceError('INVALID_REQUEST', 'The request was not understood.');
}

export function createHttpApp(options: HttpAppOptions): Express {
  const { service } = options;
  const now = options.now ?? Date.now;
  const rate = options.rate ?? DEFAULT_RATE;
  const allowRequest = limiter(rate.perMinute, now);
  const allowCreate = limiter(rate.newSessionsPerMinute, now);
  const hosts = new Set(options.allowedHosts.map((h) => h.toLowerCase()));

  const app = express();
  app.disable('x-powered-by');
  app.disable('etag');
  app.set('trust proxy', false);

  app.use((req, res, next) => {
    const started = performance.now();
    const requestId = randomUUID();
    res.locals.requestId = requestId;
    res.set({
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    });
    if (options.log !== undefined) {
      const log = options.log;
      res.on('finish', () => {
        const code = res.locals.errorCode as ApiErrorCode | undefined;
        log({ requestId, method: req.method, route: typeof res.locals.route === 'string' ? res.locals.route : '(other)', status: res.statusCode, ms: Math.round(performance.now() - started), ...(code !== undefined ? { code } : {}), ...(typeof res.locals.fault === 'string' ? { fault: res.locals.fault } : {}) });
      });
    }
    const host = (req.get('host') ?? '').toLowerCase();
    const origin = req.get('origin');
    if (!hosts.has(host) || (origin !== undefined && origin.toLowerCase() !== `http://${host}` && origin.toLowerCase() !== `https://${host}`)) {
      next(new ServiceError('FORBIDDEN_ORIGIN', 'This address is not allowed to use the service.'));
      return;
    }
    if (!allowRequest(req.socket.remoteAddress ?? '')) {
      next(new ServiceError('RATE_LIMITED', 'Too many requests. Please wait a minute and try again.'));
      return;
    }
    next();
  });

  const api = express.Router();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (req.method === 'POST' && !req.is('application/json')) {
      next(new ServiceError('UNSUPPORTED_MEDIA_TYPE', 'Requests must be sent as JSON.'));
      return;
    }
    next();
  });
  api.use(express.json({ limit: MAX_BODY, strict: true }));

  type Method = 'get' | 'post' | 'delete';
  const route = (path: string, handlers: Partial<Record<Method, (req: Request, res: Response) => void>>): void => {
    const r = api.route(path);
    for (const [method, handler] of Object.entries(handlers) as [Method, (req: Request, res: Response) => void][]) {
      r[method]((req, res) => {
        res.locals.route = `${API_PREFIX}${path}`;
        handler(req, res);
      });
    }
    r.all((_req, res) => {
      res.locals.route = `${API_PREFIX}${path}`;
      res.set('Allow', Object.keys(handlers).map((m) => m.toUpperCase()).join(', '));
      throw new ServiceError('METHOD_NOT_ALLOWED', 'This action is not available here.');
    });
  };

  // Health says only that the process answers: nothing about release state, versions or load.
  route('/health', { get: (_req, res) => void res.json({ status: 'ok' }) });
  route('/availability', { get: (_req, res) => void res.json(service.availability()) });
  route('/sessions', {
    post: (req, res) => {
      if (!allowCreate(req.socket.remoteAddress ?? '')) throw new ServiceError('RATE_LIMITED', 'Too many new sessions. Please wait a minute and try again.');
      const input = parseStart(req.body);
      if (input === undefined) throw invalid();
      res.status(201).json(service.createSession(input));
    },
  });
  route('/session', {
    get: (req, res) => void res.json(service.getSession(bearer(req))),
    delete: (req, res) => {
      service.deleteSession(bearer(req));
      res.status(204).end();
    },
  });
  route('/session/answers', {
    post: (req, res) => {
      const answer = parseAnswer(req.body);
      if (answer === undefined) throw invalid();
      res.json(service.submitAnswer(bearer(req), answer));
    },
  });
  route('/session/finish', { post: (req, res) => void res.json(service.finishEarly(bearer(req))) });
  route('/session/result', { get: (req, res) => void res.json(service.getResult(bearer(req))) });
  api.use(() => {
    throw new ServiceError('NOT_FOUND', 'There is nothing at this address.');
  });
  app.use(API_PREFIX, api);

  if (options.webRoot !== undefined) app.use(express.static(options.webRoot, { index: 'index.html', dotfiles: 'deny', redirect: false }));
  app.use(() => {
    throw new ServiceError('NOT_FOUND', 'There is nothing at this address.');
  });

  // Every failure ends here. Unexpected errors never reveal their text.
  app.use((error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    let known: ServiceError;
    if (error instanceof ServiceError) known = error;
    else {
      const type = isRecord(error) || error instanceof Error ? (error as { type?: unknown }).type : undefined;
      if (type === 'entity.too.large') known = new ServiceError('TOO_LARGE', 'The request is too large.');
      else if (typeof type === 'string' && /^(entity|encoding|charset|request)\./.test(type)) known = invalid();
      else if (error instanceof URIError) known = invalid();
      // A damaged or cut-off compressed body: body-parser passes on zlib's own error, which has a code but no type.
      else if (error instanceof Error && /^Z_[A-Z_]+$/.test(String((error as { code?: unknown }).code))) known = invalid();
      else {
        known = new ServiceError('INTERNAL', 'Something went wrong on our side. Your earlier answers are kept; please try again.');
        res.locals.fault = faultOf(error);
      }
    }
    res.locals.errorCode = known.code;
    const body: ApiError = { error: { code: known.code, message: known.message, requestId: String(res.locals.requestId) } };
    if (known.code === 'RATE_LIMITED') res.set('Retry-After', '60');
    res.status(STATUS_OF[known.code]).json(body);
  });
  return app;
}
